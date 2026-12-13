import {Component, DestroyRef, inject} from '@angular/core';
import {Title} from '@angular/platform-browser';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {RouterLink} from '@angular/router';

interface Kennzahl {
  wert: string;
  beschreibung: string;
}

interface Unterstuetzungsart {
  icon: string;
  titel: string;
  beschreibung: string;
  /** Mit `!`, weil Angular Material die Icon-Farbe sonst überschreibt. */
  iconClass: string;
  iconBgClass: string;
}

const KONTAKT_EMAIL = 'roll-mit@adfc-bw.de';
const SEITENTITEL = 'Sponsoring – Roll Mit 2027';

@Component({
  selector: 'app-sponsoring',
  standalone: true,
  imports: [MatButtonModule, MatIconModule, RouterLink],
  templateUrl: './sponsoring.html',
})
export class SponsoringComponent {
  private readonly title = inject(Title);

  protected readonly kontaktEmail = KONTAKT_EMAIL;
  protected readonly kontaktMailto = `mailto:${KONTAKT_EMAIL}?subject=${encodeURIComponent(
    'Roll Mit 2027 unterstützen',
  )}`;

  protected readonly kennzahlen: Kennzahl[] = [
    {wert: '450', beschreibung: 'Teilnehmende waren dabei'},
    {wert: '13.000 km', beschreibung: 'wurden gemeinsam geradelt'},
    {wert: '30 km', beschreibung: 'Rundfahrt durch Freiburg und sein Umland'},
  ];

  protected readonly unterstuetzungsarten: Unterstuetzungsart[] = [
    {
      icon: 'payments',
      titel: 'Finanziell',
      beschreibung:
        'Kleine Beiträge von 50–300 € für Beschilderung, Organisation und Material.',
      iconClass: '!text-baltic-blue',
      iconBgClass: 'bg-sky-reflection/25',
    },
    {
      icon: 'redeem',
      titel: 'Mit Sachspenden',
      beschreibung:
        'Getränke, Snacks, Obst oder kleine Give-aways für die Teilnehmenden.',
      iconClass: '!text-honey-bronze',
      iconBgClass: 'bg-honey-bronze/20',
    },
    {
      icon: 'storefront',
      titel: 'Vor Ort dabei',
      beschreibung:
        'Mit einem Stand oder einer Mitmach-Aktion an der Strecke oder am Start- und Zielpunkt.',
      iconClass: '!text-blaze-orange',
      iconBgClass: 'bg-blaze-orange/15',
    },
  ];

  protected readonly mehrwerte: string[] = [
    'Sichtbarkeit direkt in der Region',
    'Kontakt zu einer offenen, familienorientierten Zielgruppe',
    'Engagement für eine nachhaltige Gemeinschaftsaktion',
  ];

  constructor() {
    // Die übrigen Routen setzen keinen eigenen Titel, deshalb beim Verlassen zurücksetzen.
    const vorherigerTitel = this.title.getTitle();
    this.title.setTitle(SEITENTITEL);
    inject(DestroyRef).onDestroy(() => this.title.setTitle(vorherigerTitel));
  }
}
