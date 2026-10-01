// 유튜브 URL(watch/youtu.be/shorts/embed 등 다양한 형식)에서 영상 ID를 추출합니다.
export function extractYoutubeId(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = u.pathname.split('/').filter(Boolean)[0];
      return isValidId(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      if (u.pathname === '/watch') {
        const id = u.searchParams.get('v');
        return isValidId(id || '') ? id : null;
      }
      const match = u.pathname.match(/^\/(shorts|embed|live)\/([^/]+)/);
      if (match && isValidId(match[2])) return match[2];
    }
  } catch {
    return null;
  }
  return null;
}

function isValidId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{10,12}$/.test(id);
}

export function youtubeThumbnailUrl(id: string): string {
  return `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
}

export function youtubeEmbedUrl(id: string): string {
  return `https://www.youtube.com/embed/${id}?autoplay=1&rel=0`;
}
