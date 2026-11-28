export interface DMUser {
  id: string;
  name: string;
  avatar: string;
  status: 'online' | 'idle' | 'offline';
  lastMessage: string;
  unread?: boolean;
}

export interface DMMessage {
  id: string;
  author: string;
  initials: string;
  time: string;
  content: string;
  read?: boolean;
  reactions?: { emoji: string; count: number }[];
}

export const statusColors: Record<DMUser['status'], string> = {
  online: '#3BA55D',
  idle: '#F0B232',
  offline: '#747F8D',
};

export const dmUsers: DMUser[] = [
  { id: '1', name: 'AlexDev', avatar: 'AD', status: 'online', lastMessage: '¡Claro, te comparto el código!', unread: true },
  { id: '2', name: 'SaraDesign', avatar: 'SD', status: 'online', lastMessage: 'El mockup quedó genial' },
  { id: '3', name: 'MikeCode', avatar: 'MC', status: 'idle', lastMessage: 'Revisá el PR cuando puedas' },
  { id: '4', name: 'EmilyUI', avatar: 'EU', status: 'online', lastMessage: 'Subí los nuevos assets' },
  { id: '5', name: 'DavidPM', avatar: 'DP', status: 'online', lastMessage: 'Junta mañana a las 11' },
  { id: '6', name: 'LisaQA', avatar: 'LQ', status: 'offline', lastMessage: 'Todo listo para el release' },
];

export const dmMessages: Record<string, DMMessage[]> = {
  '1': [
    { id: '1-1', author: 'AlexDev', initials: 'AD', time: '09:58', content: '¡Buenas! ¿Tuviste chance de mirar el código que te pasé?', reactions: [{ emoji: '👀', count: 1 }] },
    { id: '1-2', author: 'elsanchezok', initials: 'ES', time: '10:05', content: 'Sí, lo estuve revisando. La lógica del estado quedó muy bien.', read: true, reactions: [{ emoji: '👍', count: 2 }] },
    { id: '1-3', author: 'AlexDev', initials: 'AD', time: '10:20', content: '¡Genial! Solo falta mejorar el render de las listas grandes.' },
    { id: '1-4', author: 'elsanchezok', initials: 'ES', time: '10:28', content: 'Perfecto, lo encaro hoy a la tarde y te aviso.', read: true },
    { id: '1-5', author: 'AlexDev', initials: 'AD', time: '10:32', content: '¡Claro, te comparto el código!', reactions: [{ emoji: '🔥', count: 1 }] },
  ],
  '2': [
    { id: '2-1', author: 'SaraDesign', initials: 'SD', time: '09:40', content: 'Te mandé el último mockup de la landing.' },
    { id: '2-2', author: 'elsanchezok', initials: 'ES', time: '09:47', content: 'Lo vi, me encanta la paleta de colores.', read: true },
    { id: '2-3', author: 'SaraDesign', initials: 'SD', time: '10:15', content: 'El mockup quedó genial', reactions: [{ emoji: '🎨', count: 3 }, { emoji: '✨', count: 1 }] },
  ],
  '3': [
    { id: '3-1', author: 'MikeCode', initials: 'MC', time: '08:30', content: 'Subí los cambios del módulo de pagos.' },
    { id: '3-2', author: 'elsanchezok', initials: 'ES', time: '08:45', content: 'Los voy a revisar hoy al mediodía.', read: true },
    { id: '3-3', author: 'MikeCode', initials: 'MC', time: '09:47', content: 'Revisá el PR cuando puedas' },
  ],
  '4': [
    { id: '4-1', author: 'EmilyUI', initials: 'EU', time: '08:05', content: 'Preparé los assets de la nueva sección.' },
    { id: '4-2', author: 'elsanchezok', initials: 'ES', time: '08:12', content: '¡Gracias! Los integro en el desarrollo.', read: true },
    { id: '4-3', author: 'EmilyUI', initials: 'EU', time: '09:02', content: 'Subí los nuevos assets' },
  ],
  '5': [
    { id: '5-1', author: 'DavidPM', initials: 'DP', time: '08:00', content: '¿Pueden hoy a la tarde con la demo del cliente?' },
    { id: '5-2', author: 'elsanchezok', initials: 'ES', time: '08:20', content: 'Dale, yo estoy disponible.', read: true },
    { id: '5-3', author: 'DavidPM', initials: 'DP', time: '10:40', content: 'Junta mañana a las 11' },
  ],
  '6': [
    { id: '6-1', author: 'LisaQA', initials: 'LQ', time: '07:55', content: 'Terminé las pruebas del release 2.4.' },
    { id: '6-2', author: 'elsanchezok', initials: 'ES', time: '08:02', content: 'Excelente trabajo, dejo el changelog listo.', read: true },
    { id: '6-3', author: 'LisaQA', initials: 'LQ', time: '09:12', content: 'Todo listo para el release' },
  ],
};
