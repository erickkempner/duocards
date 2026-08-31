'use client';
import { useState, useEffect } from 'react';
import { Bell, BellRing } from 'lucide-react';

export default function NotificationBell() {
  const [subscribed, setSubscribed] = useState(false);
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator && 'PushManager' in window) {
      setSupported(true);
      navigator.serviceWorker.ready.then(reg => {
        reg.pushManager.getSubscription().then(sub => {
          if (sub) {
            setSubscribed(true);
            // Sync with server in case it's missing from DB
            fetch('/api/subscribe', {
              method: 'POST',
              body: JSON.stringify(sub),
              headers: { 'Content-Type': 'application/json' }
            }).catch(console.error);
          }
        });
      });
    }
  }, []);

  const urlBase64ToUint8Array = (base64String: string) => {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  };

  const handleSubscribe = async () => {
    if (!supported) return alert('Notificações não suportadas neste navegador.');
    
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return alert('Permissão negada.');

    const reg = await navigator.serviceWorker.ready;
    const publicKey = 'BFYi1boTjTg4kVWjoWXoM7oXnAryXiacKMuaaAFr4MP7-YjJVAPkWs2_E9qS-Laq-IkuVhnellsCS3l87vTMRws';

    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey)
    });

    await fetch('/api/subscribe', {
      method: 'POST',
      body: JSON.stringify(sub),
      headers: { 'Content-Type': 'application/json' }
    });

    setSubscribed(true);
  };

  if (!supported) return null;

  if (subscribed) {
    return (
      <button className="btn" style={{ background: 'transparent', color: 'var(--color-primary)', padding: '8px 12px', boxShadow: 'none' }}>
        <BellRing size={20} />
      </button>
    );
  }

  return (
    <button className="btn btn-outline" style={{ padding: '8px 12px', fontSize: 12, gap: 6 }} onClick={handleSubscribe}>
      <Bell size={16} /> LEMBRETES
    </button>
  );
}
