import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from 'src/environments/environment';

@Injectable({ providedIn: 'root' })
export class CategorieService {
  constructor(private http: HttpClient) {}

  getCategories() {
    return this.http.get<any[]>(`${environment.apiUrl}/categories`);
  }

  getCategorieByNom(nom: string) {
    return this.http.get<any>(`${environment.apiUrl}/categorie/${encodeURIComponent(nom)}`);
  }

}
