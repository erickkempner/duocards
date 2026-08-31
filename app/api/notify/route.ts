import { NextResponse } from 'next/server';
import webpush from 'web-push';
import client from '@/lib/db';
import { getStreakData } from '@/app/actions';

webpush.setVapidDetails(
  'mailto:erickfodaos@gmail.com', // Dummy email is fine for now
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!
);

export async function GET(req: Request) {
  // Authorization to prevent random people from triggering it
  // But we can leave it open for demonstration purposes or require a simple secret
  const authHeader = req.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET || 'secret'}`) {
    // return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    // Check if user already studied today
    const { studiedToday } = await getStreakData();

    if (studiedToday) {
      return NextResponse.json({ success: true, message: 'User already studied today. Skipping.' });
    }

    // Get all subscriptions
    const result = await client.execute('SELECT endpoint, p256dh, auth FROM push_subscriptions');
    
    if (result.rows.length === 0) {
      return NextResponse.json({ success: true, message: 'No subscriptions found.' });
    }

    const payload = JSON.stringify({
      title: 'Hora do Duocards! 🦉',
      body: 'Não perca sua sequência! Você tem revisões pendentes para hoje. Entre agora e continue seu progresso!',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      url: '/',
    });

    const sendPromises = result.rows.map(async (row: any) => {
      const sub = {
        endpoint: row.endpoint as string,
        keys: {
          p256dh: row.p256dh as string,
          auth: row.auth as string,
        }
      };
      
      try {
        await webpush.sendNotification(sub, payload);
      } catch (err: any) {
        if (err.statusCode === 404 || err.statusCode === 410) {
          // Subscription expired or invalid, remove from DB
          await client.execute({ sql: 'DELETE FROM push_subscriptions WHERE endpoint = ?', args: [sub.endpoint] });
        } else {
          console.error('Push error:', err);
        }
      }
    });

    await Promise.all(sendPromises);

    return NextResponse.json({ success: true, sent: result.rows.length });
  } catch (error) {
    console.error('Notify error:', error);
    return NextResponse.json({ error: 'Failed to send notifications' }, { status: 500 });
  }
}
