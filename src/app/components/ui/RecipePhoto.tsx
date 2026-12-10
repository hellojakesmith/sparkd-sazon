import { ImgHTMLAttributes, useEffect, useMemo, useRef, useState } from 'react';
import { recipePhotoUrl } from '../../services/recipeService';

type RecipePhotoProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  src: string;
  maxRetries?: number;
  retryDelayMs?: number;
};

function buildRetryUrl(baseUrl: string, attempt: number): string {
  const authUrl = recipePhotoUrl(baseUrl);
  const separator = authUrl.includes('?') ? '&' : '?';
  return `${authUrl}${separator}imgAttempt=${attempt}&imgTs=${Date.now()}`;
}

export function RecipePhoto({ src, maxRetries = 2, retryDelayMs = 450, onError, ...imgProps }: RecipePhotoProps) {
  const [attempt, setAttempt] = useState(0);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    setAttempt(0);
  }, [src]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const resolvedSrc = useMemo(() => buildRetryUrl(src, attempt), [src, attempt]);

  return (
    <img
      {...imgProps}
      src={resolvedSrc}
      onError={(event) => {
        if (attempt < maxRetries) {
          timeoutRef.current = window.setTimeout(() => {
            setAttempt((prev) => prev + 1);
          }, retryDelayMs);
        }

        onError?.(event);
      }}
    />
  );
}
