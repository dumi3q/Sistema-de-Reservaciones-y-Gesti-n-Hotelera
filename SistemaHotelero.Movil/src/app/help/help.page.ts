import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonContent, IonButton } from '@ionic/angular';

/** Explica los recorridos principales y dirige las consultas hacia las solicitudes de recepción. */
@Component({
  selector: 'app-help',
  imports: [RouterLink, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonContent, IonButton],
  templateUrl: './help.page.html',
  styleUrl: './help.page.scss',
})
export class HelpPage {}
