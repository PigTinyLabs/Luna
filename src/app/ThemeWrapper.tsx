import { useEffect, useMemo } from 'react';
import type { ReactElement } from 'react';
import { useAuth } from '../shared/contexts/useAuth';
import { analyzeImageBrightness } from '../shared/utils/colorUtils';

export function ThemeWrapper({ children }: { children: ReactElement }) {
  const { currentUser } = useAuth();

  const { bgImage, imageSource, bodyBackground } = useMemo(() => {
    const rawBg = currentUser?.themeBackground;
    let resolvedBg: string | null = null;
    let resolvedImage = '';

    if (rawBg === 'local' && currentUser?.customBgDataUrl) {
      resolvedImage = currentUser.customBgDataUrl;
      resolvedBg = `url(${resolvedImage})`;
    } else if (rawBg && rawBg.startsWith('url(')) {
      const match = rawBg.match(/url\(['"]?(.*?)['"]?\)/);
      if (match) resolvedImage = match[1];
      resolvedBg = rawBg;
    } else if (rawBg && rawBg.startsWith('http')) {
      resolvedImage = rawBg;
      resolvedBg = `url(${rawBg})`;
    }

    const isImage = Boolean(resolvedBg && resolvedBg !== 'var(--background)' && !resolvedBg.includes('gradient'));
    return {
      bgImage: isImage ? resolvedBg : null,
      imageSource: isImage ? resolvedImage : '',
      bodyBackground: isImage
        ? 'transparent'
        : rawBg && rawBg !== 'var(--background)'
          ? rawBg
          : 'var(--background)',
    };
  }, [currentUser?.themeBackground, currentUser?.customBgDataUrl]);

  useEffect(() => {
    document.body.style.background = bodyBackground;
    if (imageSource) {
      let active = true;
      void analyzeImageBrightness(imageSource).then((theme) => {
        if (!active) return;
        if (theme === 'light') {
          document.body.classList.add('theme-light');
          document.body.classList.remove('theme-dark');
        } else {
          document.body.classList.add('theme-dark');
          document.body.classList.remove('theme-light');
        }
      });
      return () => {
        active = false;
      };
    }
    document.body.classList.remove('theme-light', 'theme-dark');
  }, [bodyBackground, imageSource]);

  return (
    <>
      {bgImage && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100vw',
            height: '100dvh',
            zIndex: -1,
            background: bgImage,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
          }}
        />
      )}
      {children}
    </>
  );
}
