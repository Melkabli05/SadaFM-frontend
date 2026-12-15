import type { Routes } from '@angular/router';

const loadChats = () => import('./pages/chats.page').then((module) => module.ChatsPage);
export const CHATS_ROUTES: Routes = [
  { path: ':conversationId', title: 'Chats', loadComponent: loadChats },
  { path: '', pathMatch: 'full', title: 'Chats', loadComponent: loadChats },
];
