// 📱 Só recebe os avisos. A página vem sempre do PC, nada fica guardado no celular.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.titulo || 'PokeDeck', { body: d.corpo || '', icon: '/icone.png', ...(d.assunto ? { tag: d.assunto, data: d.assunto } : {}) }));
});
self.addEventListener('notificationclick', (e) => {
  const resumo = e.notification.data === 'resumo';
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((js) => {
    if (!js[0]) return self.clients.openWindow(resumo ? '/#resumo' : '/');
    if (resumo) js[0].postMessage('resumo');
    return js[0].focus();
  }));
});
