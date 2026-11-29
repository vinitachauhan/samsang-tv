const sizes = { sm: 'h-8 w-8 text-sm', md: 'h-10 w-10 text-base', lg: 'h-20 w-20 text-3xl', xl: 'h-28 w-28 text-4xl' };

// User picture, or the first letter on a coloured background.
export default function Avatar({ name = '', src, color = '#1d6ff2', size = 'md', className = '' }) {
  const base = `${sizes[size]} shrink-0 rounded-full object-cover ${className}`;
  if (src) return <img src={src} alt={name} className={base} loading="lazy" />;
  return (
    <span aria-hidden className={`${base} flex items-center justify-center font-display font-bold text-white`} style={{ background: color }}>
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}
