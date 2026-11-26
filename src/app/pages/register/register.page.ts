import { Component, type OnInit, OnDestroy } from "@angular/core"
import { Router } from "@angular/router"
import { LoadingController, ToastController } from "@ionic/angular"
import { CommonModule } from "@angular/common"
import { FormsModule } from "@angular/forms"
import { IonicModule } from "@ionic/angular"
import { HttpClient } from "@angular/common/http"
import { environment } from "../../../environments/environment"
import { AuthService } from "../../services/auth.service"
import { Subscription } from "rxjs"

const PERSON_TEXT_REGEX = /^[\p{L}]+(?:[ '\u2019-][\p{L}]+)*$/u
const POSTAL_CODE_REGEX = /^\d{5}$/
interface CommuneSuggestion { nom: string; codesPostaux: string[]; code?: string }

@Component({
  selector: "app-register",
  templateUrl: "./register.page.html",
  styleUrls: ["./register.page.scss"],
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
})
export class RegisterPage implements OnInit, OnDestroy {
  userData = {
    nom: "",
    prenom: "",
    email: "",
    password: "",
    ville: "",
    codePostal: "",
  }

  confirmPassword = ""
  errorMessage = ""
  isSubmitting = false
  nomInvalid = false
  prenomInvalid = false
  villeInvalid = false
  codePostalInvalid = false
  emailInvalid = false;
passwordInvalid = false;
passwordMismatch = false;
confirmEmail = ""
emailMismatch = false
  citySuggestions: CommuneSuggestion[] = []
  postalSuggestions: CommuneSuggestion[] = []
  selectedCommune: CommuneSuggestion | null = null
  cityLookupLoading = false
  postalLookupLoading = false
  addressLookupMessage = ''
  showPostalEntry = false
  manualAddress = false
  private citySearchTimer?: number
  private postalSearchTimer?: number
  private cityLookupSubscription?: Subscription
  private postalLookupSubscription?: Subscription

  constructor(
    private http: HttpClient,
    private router: Router,
    private loadingController: LoadingController,
    private toastController: ToastController,
    private authService: AuthService,
  ) {}

  ngOnInit() {
    this.validateFormLive();
    if (this.authService.isLoggedIn()) {
      this.router.navigate(["/home"])
    }
  }

  ngOnDestroy(): void {
    if (this.citySearchTimer) window.clearTimeout(this.citySearchTimer)
    if (this.postalSearchTimer) window.clearTimeout(this.postalSearchTimer)
    this.cityLookupSubscription?.unsubscribe()
    this.postalLookupSubscription?.unsubscribe()
  }

  get postalFieldVisible(): boolean {
    return this.showPostalEntry || this.manualAddress || !!this.selectedCommune
  }

  onCityChanged(value: string): void {
    this.userData.ville = value;
    this.selectedCommune = null;
    this.userData.codePostal = '';
    this.citySuggestions = [];
    this.postalSuggestions = [];
    this.addressLookupMessage = '';
    this.cityLookupLoading = false;
    this.postalLookupLoading = false;
    this.validateFormLive();
    this.cityLookupSubscription?.unsubscribe();
    if (this.citySearchTimer) window.clearTimeout(this.citySearchTimer);

    const query = value.trim();
    if (query.length < 2 || !/^[\p{L}\s'’\-]+$/u.test(query)) return;
    this.citySearchTimer = window.setTimeout(() => this.searchCities(query), 250);
  }

  private searchCities(query: string): void {
    const params = new URLSearchParams({ nom: query, fields: 'nom,codesPostaux', boost: 'population', limit: '8' });
    this.cityLookupLoading = true;
    this.cityLookupSubscription = this.http.get<CommuneSuggestion[]>(`${environment.geoApiUrl}?${params}`).subscribe({
      next: rows => {
        this.cityLookupLoading = false;
        if (this.userData.ville.trim() !== query) return;
        this.citySuggestions = (rows || []).filter(row => row.nom && row.codesPostaux?.length && this.isValidPersonText(row.nom));
        if (!this.citySuggestions.length) this.addressLookupMessage = 'Aucune ville trouvée. Tu peux saisir les informations manuellement.';
      },
      error: () => {
        this.cityLookupLoading = false;
        this.addressLookupMessage = 'La recherche de ville est momentanément indisponible. Tu peux saisir les informations manuellement.';
      }
    });
  }

  onPostalChanged(value: string): void {
    const postalCode = value.replace(/\D/g, '').slice(0, 5);
    this.userData.codePostal = postalCode;
    this.selectedCommune = null;
    this.userData.ville = '';
    this.citySuggestions = [];
    this.postalSuggestions = [];
    this.addressLookupMessage = '';
    this.cityLookupLoading = false;
    this.postalLookupLoading = false;
    this.validateFormLive();
    this.postalLookupSubscription?.unsubscribe();
    if (this.postalSearchTimer) window.clearTimeout(this.postalSearchTimer);
    if (postalCode.length !== 5) return;
    this.postalSearchTimer = window.setTimeout(() => this.searchPostalCode(postalCode), 150);
  }

  private searchPostalCode(postalCode: string): void {
    const params = new URLSearchParams({ codePostal: postalCode, fields: 'nom,codesPostaux', limit: '20' });
    this.postalLookupLoading = true;
    this.postalLookupSubscription = this.http.get<CommuneSuggestion[]>(`${environment.geoApiUrl}?${params}`).subscribe({
      next: rows => {
        this.postalLookupLoading = false;
        if (this.userData.codePostal !== postalCode) return;
        const matches = (rows || []).filter(row => row.nom && row.codesPostaux?.includes(postalCode) && this.isValidPersonText(row.nom));
        if (!matches.length) {
          this.addressLookupMessage = 'Code postal introuvable. Tu peux saisir la ville manuellement.';
          return;
        }
        this.chooseCommune(matches[0], postalCode);
        this.postalSuggestions = matches.length > 1 ? matches : [];
      },
      error: () => {
        this.postalLookupLoading = false;
        this.addressLookupMessage = 'La recherche du code postal est momentanément indisponible.';
      }
    });
  }

  chooseCommune(commune: CommuneSuggestion, postalCode?: string): void {
    this.selectedCommune = commune;
    this.userData.ville = commune.nom;
    this.userData.codePostal = postalCode || commune.codesPostaux[0] || '';
    this.citySuggestions = [];
    this.postalSuggestions = [];
    this.addressLookupMessage = '';
    this.showPostalEntry = true;
    this.manualAddress = false;
    this.validateFormLive();
  }

  revealPostalEntry(): void {
    this.showPostalEntry = true;
    this.addressLookupMessage = 'Entre les 5 chiffres : la ville correspondante sera proposée automatiquement.';
  }

  useManualAddress(): void {
    this.manualAddress = true;
    this.showPostalEntry = true;
    this.selectedCommune = null;
    this.citySuggestions = [];
    this.postalSuggestions = [];
    this.addressLookupMessage = 'Saisis toi-même la ville et son code postal.';
  }

  validateFormLive() {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

    this.nomInvalid = this.userData.nom.length > 0 && !this.isValidPersonText(this.userData.nom)
    this.prenomInvalid = this.userData.prenom.length > 0 && !this.isValidPersonText(this.userData.prenom)
    this.villeInvalid = this.userData.ville.length > 0 && !this.isValidPersonText(this.userData.ville)
    this.codePostalInvalid = this.userData.codePostal.length > 0 && !/^\d{0,5}$/.test(this.userData.codePostal)
    this.emailInvalid = this.userData.email.length > 0 && !emailRegex.test(this.userData.email.trim())
    this.emailMismatch = this.userData.email.trim().toLowerCase() !== this.confirmEmail.trim().toLowerCase() && this.confirmEmail.length > 0

    this.passwordInvalid = this.userData.password.length > 0 && this.userData.password.length < 8
    this.passwordMismatch = this.userData.password !== this.confirmPassword && this.confirmPassword.length > 0
  }

  private isValidPersonText(value: string): boolean {
    return PERSON_TEXT_REGEX.test(value.trim().normalize("NFC"))
  }


  async register() {
    if (
      !this.userData.nom ||
      !this.userData.prenom ||
      !this.userData.email ||
      !this.userData.password ||
      !this.userData.ville ||
      !this.userData.codePostal ||
      !this.confirmPassword
    ) {
      this.errorMessage = "Tous les champs sont obligatoires"
      return
    }

    if (!this.isValidPersonText(this.userData.nom)) {
      this.errorMessage = "Le nom doit contenir uniquement des lettres, espaces, apostrophes ou tirets."
      return
    }
    if (!this.isValidPersonText(this.userData.prenom)) {
      this.errorMessage = "Le prénom doit contenir uniquement des lettres, espaces, apostrophes ou tirets."
      return
    }
    if (!this.isValidPersonText(this.userData.ville)) {
      this.errorMessage = "La ville doit contenir uniquement des lettres, espaces, apostrophes ou tirets."
      return
    }

    if (!this.selectedCommune && !this.manualAddress) {
      this.errorMessage = "Choisis une ville dans les suggestions, ou sélectionne la saisie manuelle."
      return
    }

    if (!POSTAL_CODE_REGEX.test(this.userData.codePostal.trim())) {
      this.errorMessage = "Le code postal doit contenir 5 chiffres"
      return
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(this.userData.email)) {
      this.errorMessage = "Veuillez entrer une adresse email valide"
      return
    }

    if (this.userData.password.length < 8) {
      this.errorMessage = "Le mot de passe doit contenir au moins 8 caractères"
      return
    }

    if (this.userData.password !== this.confirmPassword) {
      this.errorMessage = "Les mots de passe ne correspondent pas"
      return
    }

    this.isSubmitting = true
    this.errorMessage = ""

    const loading = await this.loadingController.create({
      message: "Inscription en cours...",
      spinner: "circles",
    })
    await loading.present()

    const apiUrl = environment.apiUrl.replace(/\/+$/, "")
    const registrationData = {
      ...this.userData,
      nom: this.userData.nom.trim().normalize("NFC"),
      prenom: this.userData.prenom.trim().normalize("NFC"),
      email: this.userData.email.trim().toLowerCase(),
      ville: this.userData.ville.trim().normalize("NFC"),
      codePostal: this.userData.codePostal.trim(),
    }

    this.http.post(`${apiUrl}/register`, registrationData).subscribe({
      next: async (response: any) => {
        loading.dismiss()
        this.isSubmitting = false

        const toast = await this.toastController.create({
          message: "Inscription réussie ! Vous pouvez maintenant vous connecter.",
          duration: 3000,
          position: "bottom",
          color: "success",
        })
        toast.present()

        this.router.navigate(["/login"])
      },
      error: async (error) => {
        loading.dismiss()
        this.isSubmitting = false

        let errorMsg = "Une erreur est survenue lors de l'inscription."
        if (error.error && error.error.message) {
          errorMsg = error.error.message
        }

        this.errorMessage = errorMsg

        const toast = await this.toastController.create({
          message: errorMsg,
          duration: 3000,
          position: "bottom",
          color: "danger",
        })
        toast.present()
      },
    })
  }
}
