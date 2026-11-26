import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { forkJoin } from 'rxjs';
import { environment } from 'src/environments/environment';

type AdminTab = 'overview' | 'users' | 'categories' | 'enseignes';
type AdminCategory = { id?: number; nom: string; image: string | null; couleur: string };
type AdminUser = { id: number; email: string; nom: string | null; prenom: string | null; name: string | null; ville: string | null; codePostal: string | null; roles: string[] };
type AdminEnseigne = {
  id?: number; nom: string; numeroTelephone: string; adresse: string; latitude: number | null;
  longitude: number | null; photo: string; description: string; pointsCle: string;
  website: string; slogan: string; categoryIds: number[];
};

const emptyEnseigne = (): AdminEnseigne => ({
  nom: '', numeroTelephone: '', adresse: '', latitude: null, longitude: null,
  photo: '', description: '', pointsCle: '', website: '', slogan: '', categoryIds: []
});

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  templateUrl: './admin.page.html',
  styleUrls: ['./admin.page.scss']
})
export class AdminPage implements OnInit {
  private readonly api = `${environment.apiUrl}/admin`;
  tab: AdminTab = 'overview';
  stats = { users: 0, enseignes: 0, categories: 0, notations: 0 };
  users: AdminUser[] = [];
  enseignes: AdminEnseigne[] = [];
  categories: AdminCategory[] = [];
  enseigneForm = emptyEnseigne();
  categoryForm: AdminCategory = { nom: '', image: null, couleur: '#E09839' };
  editingEnseigne = false;
  editingCategory = false;
  showEnseigneForm = false;
  showCategoryForm = false;
  loading = true;
  saving = false;
  error = '';
  notice = '';

  constructor(private http: HttpClient) {}

  ngOnInit(): void { this.reload(); }

  reload(): void {
    this.loading = true;
    this.error = '';
    forkJoin({
      stats: this.http.get<typeof this.stats>(`${this.api}/dashboard`),
      users: this.http.get<any[]>(`${this.api}/users`),
      categories: this.http.get<AdminCategory[]>(`${this.api}/categories`),
      enseignes: this.http.get<any[]>(`${this.api}/enseignes`)
    }).subscribe({
      next: result => {
        this.stats = result.stats;
        this.users = result.users.map(row => ({
          id: Number(row.id), email: row.email, nom: row.nom, prenom: row.prenom,
          name: row.name, ville: row.ville, codePostal: row.codePostal,
          roles: Array.isArray(row.roles) ? row.roles : JSON.parse(row.roles || '[]')
        }));
        this.categories = result.categories;
        this.enseignes = result.enseignes.map(row => ({
          id: row.id, nom: row.nom, numeroTelephone: row.numero_telephone ?? '',
          adresse: row.adresse ?? '', latitude: row.latitude == null ? null : Number(row.latitude),
          longitude: row.longitude == null ? null : Number(row.longitude), photo: row.photo ?? '',
          description: row.description ?? '',
          pointsCle: Array.isArray(row.points_cle) ? row.points_cle.join('\n') : '',
          website: row.website ?? '', slogan: row.slogan ?? '',
          categoryIds: (row.categoryIds ?? []).map(Number)
        }));
        this.loading = false;
      },
      error: err => {
        this.loading = false;
        this.error = err?.status === 401 || err?.status === 403
          ? 'Ton compte n’a pas les droits administrateur. Déconnecte-toi puis reconnecte-toi après l’activation du rôle.'
          : err?.status === 404
            ? 'Les routes admin ne sont pas encore déployées. Redéploie le backend et le frontend.'
            : err?.error?.message || 'Impossible de charger les données. Vérifie le déploiement de l’API puis réessaie.';
      }
    });
  }

  selectTab(tab: AdminTab): void { this.tab = tab; this.clearMessages(); }
  setSelectedCategories(values: string[]): void { this.enseigneForm.categoryIds = values.map(Number); }
  get selectedCategoryValues(): string[] { return this.enseigneForm.categoryIds.map(id => String(id)); }
  get recentUsers(): AdminUser[] { return this.users.slice(0, 5); }

  addEnseigne(): void { this.enseigneForm = emptyEnseigne(); this.editingEnseigne = false; this.showEnseigneForm = true; this.clearMessages(); }
  editEnseigne(item: AdminEnseigne): void {
    this.enseigneForm = { ...item, categoryIds: [...item.categoryIds] };
    this.editingEnseigne = true;
    this.showEnseigneForm = true;
    this.clearMessages();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  resetEnseigneForm(): void { this.enseigneForm = emptyEnseigne(); this.editingEnseigne = false; this.showEnseigneForm = false; }

  saveEnseigne(): void {
    this.saving = true;
    this.clearMessages();
    const request = this.editingEnseigne && this.enseigneForm.id
      ? this.http.put(`${this.api}/enseignes/${this.enseigneForm.id}`, this.enseigneForm)
      : this.http.post(`${this.api}/enseignes`, this.enseigneForm);
    request.subscribe({
      next: () => { this.notice = this.editingEnseigne ? 'Enseigne mise à jour.' : 'Enseigne créée.'; this.resetEnseigneForm(); this.saving = false; this.reload(); },
      error: err => { this.saving = false; this.showError(err); }
    });
  }
  deleteEnseigne(item: AdminEnseigne): void {
    if (!item.id || !window.confirm(`Supprimer « ${item.nom} » ?`)) return;
    this.http.delete(`${this.api}/enseignes/${item.id}`).subscribe({
      next: () => { this.notice = 'Enseigne supprimée.'; this.reload(); }, error: err => this.showError(err)
    });
  }

  addCategory(): void { this.resetCategoryForm(); this.showCategoryForm = true; this.clearMessages(); }
  editCategory(item: AdminCategory): void { this.categoryForm = { ...item }; this.editingCategory = true; this.showCategoryForm = true; this.clearMessages(); }
  resetCategoryForm(): void { this.categoryForm = { nom: '', image: null, couleur: '#E09839' }; this.editingCategory = false; this.showCategoryForm = false; }
  saveCategory(): void {
    this.saving = true;
    this.clearMessages();
    const request = this.editingCategory && this.categoryForm.id
      ? this.http.put(`${this.api}/categories/${this.categoryForm.id}`, this.categoryForm)
      : this.http.post(`${this.api}/categories`, this.categoryForm);
    request.subscribe({
      next: () => { this.notice = this.editingCategory ? 'Catégorie mise à jour.' : 'Catégorie créée.'; this.resetCategoryForm(); this.saving = false; this.reload(); },
      error: err => { this.saving = false; this.showError(err); }
    });
  }
  deleteCategory(item: AdminCategory): void {
    if (!item.id || !window.confirm(`Supprimer « ${item.nom} » ?`)) return;
    this.http.delete(`${this.api}/categories/${item.id}`).subscribe({
      next: () => { this.notice = 'Catégorie supprimée.'; this.reload(); }, error: err => this.showError(err)
    });
  }

  private showError(err: any): void { this.error = err?.error?.message || 'Une erreur est survenue. Vérifie tes droits admin et réessaie.'; }
  private clearMessages(): void { this.error = ''; this.notice = ''; }
}
