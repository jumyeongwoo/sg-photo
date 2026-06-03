import { NextResponse } from 'next/server';
import webpush from 'web-push';

webpush.setVapidDetails(
  process.env.VAPID_SUBJECT || 'mailto:jumyeongwoo@gmail.com',
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '',
  process.env.VAPID_PRIVATE_KEY || ''
);

export async function POST(req: Request) {
  const { subscription, title, body } = await req.json();

  try {
    await webpush.sendNotification(subscription, JSON.stringify({ title, body }));
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("알림 발송 실패:", error);
    return NextResponse.json({ success: false, error }, { status: 500 });
  }
}