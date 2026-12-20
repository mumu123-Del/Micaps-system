import type { ImgHTMLAttributes } from 'react';

// Dynamic forecast URLs and local data URIs must retain their original pixels
// and native load/error callbacks. Do not route them through the image proxy.
export function ProductImage({ alt, ...props }: ImgHTMLAttributes<HTMLImageElement> & { alt: string }) {
  return (
    <picture style={{ display: 'contents' }}>
      <img decoding="async" loading="lazy" {...props} alt={alt} />
    </picture>
  );
}
