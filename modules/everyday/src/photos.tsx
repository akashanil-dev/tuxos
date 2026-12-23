import { useEffect, useRef, useState } from 'react';
import { WALLPAPERS } from '@tuxos/appearance';
import type { AppViewProps } from '@tuxos/system';
import './everyday.css';

interface Photo { id: string; name: string; url: string; thumb: string; own?: boolean }
const BUILT_IN: Photo[] = WALLPAPERS.map(({ id, name }) => ({ id, name, url: `/wallpapers/${id}.webp`, thumb: `/wallpapers/thumbs/${id}.webp` }));

export default function Photos({ system, active }: AppViewProps) {
  const [photos, setPhotos] = useState(BUILT_IN);
  const [shown, setShown] = useState<number | null>(null);
  const [zoom, setZoom] = useState(false);
  const [notice, setNotice] = useState('');
  const own = useRef<string[]>([]);
  useEffect(() => () => { own.current.forEach(url => URL.revokeObjectURL(url)); }, []);
  const photo = shown === null ? null : photos[shown];
  const move = (by: number) => { setZoom(false); setNotice(''); setShown(value => value === null ? null : (value + by + photos.length) % photos.length); };
  useEffect(() => {
    if (active === false || shown === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key === 'ArrowLeft') move(-1);
      else if (event.key === 'ArrowRight') move(1);
      else if (event.key === 'Escape') setShown(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const add = (files: FileList | null) => {
    const added = [...files ?? []].filter(file => file.type.startsWith('image/')).map(file => {
      const url = URL.createObjectURL(file);
      own.current.push(url);
      return { id: url, name: file.name, url, thumb: url, own: true };
    });
    if (!added.length) return;
    setPhotos(list => [...added, ...list]); setShown(0);
  };
  const setWallpaper = async (item: Photo) => {
    const result = await system.dispatch('session.setWallpaper', { wallpaper: item.id });
    setNotice(result.ok ? 'Wallpaper changed. Move this window to see it.' : result.error.message);
  };
  return <div className="photos">
    <header className="app-toolbar">
      {photo ? <><button onClick={() => setShown(null)}>← All photos</button><strong>{photo.name}</strong><span className="spacer" />
        {!photo.own && <button onClick={() => void setWallpaper(photo)}>Set as wallpaper</button>}
        <button aria-pressed={zoom} onClick={() => setZoom(!zoom)}>{zoom ? 'Fit to window' : 'Actual size'}</button></>
        : <><strong>All photos</strong><span className="spacer" /><label className="file-button">Open your own…<input type="file" accept="image/*" multiple onChange={event => { add(event.target.files); event.target.value = ''; }} /></label></>}
    </header>
    {notice && <p className="app-notice" role="status">{notice}</p>}
    {photo ? <div className={`photo-stage ${zoom ? 'zoomed' : ''}`}>
      <button aria-label="Previous photo" onClick={() => move(-1)}>‹</button>
      <div><img src={photo.url} alt={photo.name} draggable={false} /></div>
      <button aria-label="Next photo" onClick={() => move(1)}>›</button>
    </div> : <><div className="photo-grid">{photos.map((item, index) => <button key={item.id} onClick={() => { setNotice(''); setShown(index); }}><img src={item.thumb} alt="" loading="lazy" /><span>{item.name}</span></button>)}</div>
      <p className="app-footnote">Photos you open stay in this browser tab. They are not uploaded or saved.</p></>}
  </div>;
}
