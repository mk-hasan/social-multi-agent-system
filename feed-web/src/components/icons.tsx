type IconProps = { className?: string; filled?: boolean };

export function IconHome({ className = "w-[26px] h-[26px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12 9.465 3.839 3.963a.75.75 0 0 0-.839.15 1 1 0 0 0-.15.839V20a1 1 0 0 0 1 1h6.5a.75.75 0 0 0 .75-.75v-6.5a.75.75 0 0 1 .75-.75h2a.75.75 0 0 1 .75.75V20a1 1 0 0 0 1 1H20a1 1 0 0 0 1-1V4.952a1 1 0 0 0-.15-.839.75.75 0 0 0-.839-.15L12 9.465Z" />
    </svg>
  );
}

export function IconSearch({ className = "w-[26px] h-[26px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M10.25 3.75c-3.59 0-6.5 2.91-6.5 6.5s2.91 6.5 6.5 6.5c1.795 0 3.419-.726 4.596-1.904 1.178-1.177 1.904-2.801 1.904-4.596 0-3.59-2.91-6.5-6.5-6.5Zm-8.5 6.5c0-4.694 3.806-8.5 8.5-8.5s8.5 3.806 8.5 8.5-3.806 8.5-8.5 8.5-8.5-3.806-8.5-8.5Z" />
      <path d="M21.707 20.293 18.02 16.61a.75.75 0 1 0-1.06 1.06l3.687 3.686a.75.75 0 0 0 1.06-1.06Z" />
    </svg>
  );
}

export function IconBell({ className = "w-[26px] h-[26px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M11.996 2a4.885 4.885 0 0 0-4.885 4.884c0 .4-.013.792-.036 1.173-.983.932-1.652 2.144-1.652 3.523v2.573l-.848 1.597a1 1 0 0 0 .874 1.482h13.102a1 1 0 0 0 .874-1.482l-.848-1.597v-2.573c0-1.379-.669-2.591-1.652-3.523a11.4 11.4 0 0 1-.036-1.173A4.885 4.885 0 0 0 11.996 2Zm-6.385 16.427c.584 2.506 2.778 4.573 5.385 4.573s4.801-2.067 5.385-4.573H5.611Z" />
    </svg>
  );
}

export function IconMail({ className = "w-[26px] h-[26px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M1.998 5.5c0-1.381 1.119-2.5 2.5-2.5h15c1.381 0 2.5 1.119 2.5 2.5v13c0 1.381-1.119 2.5-2.5 2.5h-15c-1.381 0-2.5-1.119-2.5-2.5v-13Zm2.5-.5c-.276 0-.5.224-.5.5v2.764l8 5.262 8-5.262V5.5c0-.276-.224-.5-.5-.5h-15Zm15.5 4.236-8 5.262-8-5.262V18.5c0 .276.224.5.5.5h15c.276 0 .5-.224.5-.5v-8.764Z" />
    </svg>
  );
}

export function IconBookmark({ className = "w-[18px] h-[18px]", filled }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={filled ? 0 : 1.75}>
      {!filled && (
        <path d="M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5Z" />
      )}
      {filled && (
        <path d="M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5Z" />
      )}
    </svg>
  );
}

export function IconReply({ className = "w-[18px] h-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M1.751 10.725c0-.845.682-1.532 1.523-1.532h4.006c.848 0 1.524.695 1.524 1.536v6.433c0 .845-.682 1.532-1.523 1.532H3.274c-.841 0-1.523-.687-1.523-1.532v-6.433Zm8.993 8.052-.893-.892a5.77 5.77 0 0 1-3.162-.864 5.732 5.732 0 0 1-1.812-1.812 5.732 5.732 0 0 1-.864-3.162l-.013-.026c.001-.001.001-.001 0 0l.012.026a11.25 11.25 0 0 0 5.456 2.664 11.253 11.253 0 0 0 6.456-2.664l.012-.026-.013.026a5.769 5.769 0 0 1-.864 3.162 5.732 5.732 0 0 1-1.812 1.812 5.77 5.77 0 0 1-3.162.864l-.893.892Z" />
    </svg>
  );
}

export function IconRepost({ className = "w-[18px] h-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88ZM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2Z" />
    </svg>
  );
}

export function IconHeart({ className = "w-[18px] h-[18px]", filled }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={filled ? 0 : 1.75}>
      <path d="M16.697 5.5c-1.222-.06-2.679.51-3.89 2.16l-.805 1.09-.806-1.09C9.984 6.01 8.526 5.44 7.304 5.5c-1.243.07-2.349.78-2.91 1.91-.552 1.12-.633 2.78.479 4.82 1.074 1.97 3.941 4.64 6.501 6.32 2.56-1.68 5.427-4.35 6.501-6.32 1.112-2.04 1.03-3.7.477-4.82-.561-1.13-1.666-1.84-2.91-1.91Z" />
    </svg>
  );
}

export function IconShare({ className = "w-[18px] h-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12 2.59l5.7 5.7-1.41 1.42L13 6.41V16h-2V6.41l-3.29 3.3-1.41-1.42L12 2.59ZM5 18c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-5h2v5c0 1.65-1.35 3-3 3H6c-1.65 0-3-1.35-3-3v-5h2v5Z" />
    </svg>
  );
}

export function IconViews({ className = "w-[18px] h-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M8.75 21V3h2v18h-2ZM18 21V8.5h2V21h-2ZM4 21l.004-10h2L6 21H4Zm9.248 0v-7h2v7h-2Z" />
    </svg>
  );
}

export function IconMore({ className = "w-[18px] h-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M3 12c0-1.1.9-2 2-2s2 .9 2 2-.9 2-2 2-2-.9-2-2Zm9 0c0-1.1.9-2 2-2s2 .9 2 2-.9 2-2 2-2-.9-2-2Zm7 0c0-1.1.9-2 2-2s2 .9 2 2-.9 2-2 2-2-.9-2-2Z" />
    </svg>
  );
}

export function IconImage({ className = "w-[20px] h-[20px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M3 5.5C3 4.12 4.12 3 5.5 3h13C19.88 3 21 4.12 21 5.5v13c0 1.38-1.12 2.5-2.5 2.5h-13C4.12 21 3 19.88 3 18.5v-13ZM5.5 5c-.28 0-.5.22-.5.5v13c0 .28.22.5.5.5h13c.28 0 .5-.22.5-.5v-13c0-.28-.22-.5-.5-.5h-13ZM6 8.5c0-.83.67-1.5 1.5-1.5S9 7.67 9 8.5 8.33 10 7.5 10 6 9.33 6 8.5Zm12.5 7.75-3.5-4.25L9 16.5l-2-2.5L4.5 17h15l-1-1.25Z" />
    </svg>
  );
}

export function IconGif({ className = "w-[20px] h-[20px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M3 5.5C3 4.12 4.12 3 5.5 3h13C19.88 3 21 4.12 21 5.5v13c0 1.38-1.12 2.5-2.5 2.5h-13C4.12 21 3 19.88 3 18.5v-13ZM5.5 5c-.28 0-.5.22-.5.5v13c0 .28.22.5.5.5h13c.28 0 .5-.22.5-.5v-13c0-.28-.22-.5-.5-.5h-13ZM7 8h2v8H7V8Zm4 0h1.5c1.38 0 2.5 1.12 2.5 2.5V14c0 1.38-1.12 2.5-2.5 2.5H11V8Zm2 5.5c0 .28-.22.5-.5.5H13v-1h1.5c.28 0 .5.22.5.5v.5Zm3-5.5h2v1.5H16v1.5h1.5V14H16v2h-2V8h3Z" />
    </svg>
  );
}

export function IconPoll({ className = "w-[20px] h-[20px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M6 5c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2Zm0 9c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2Zm0 9c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2Zm12-9c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2Zm0 9c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2Z" />
    </svg>
  );
}

export function IconEmoji({ className = "w-[20px] h-[20px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M8 9.5C8 8.12 9.12 7 10.5 7S13 8.12 13 9.5 11.88 12 10.5 12 8 10.88 8 9.5ZM14.5 7C13.12 7 12 8.12 12 9.5s1.12 2.5 2.5 2.5S17 10.88 17 9.5 15.88 7 14.5 7ZM12 18c2.28 0 4.22-1.66 5-4H7c.78 2.34 2.72 4 5 4ZM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2Zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8Z" />
    </svg>
  );
}

export function IconSchedule({ className = "w-[20px] h-[20px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2Zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8Zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67V7Z" />
    </svg>
  );
}

export function IconVerified({ className = "w-[18px] h-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="#1d9bf0">
      <path d="M22.5 12.5c0-1.58-.875-2.95-2.148-3.6.154-.435.238-.905.238-1.4 0-2.21-1.71-3.998-3.818-3.998-.47 0-.92.084-1.336.25C14.818 2.415 13.51 1.5 12 1.5s-2.816.917-3.437 2.25c-.415-.165-.866-.25-1.336-.25-2.11 0-3.818 1.79-3.818 4 0 .494.083.964.237 1.4-1.272.65-2.147 2.018-2.147 3.6 0 1.495.782 2.798 1.942 3.486-.02.17-.032.34-.032.514 0 2.21 1.708 4 3.818 4 .47 0 .92-.086 1.335-.25.62 1.334 1.926 2.25 3.437 2.25 1.512 0 2.818-.916 3.437-2.25.415.163.865.248 1.336.248 2.11 0 3.818-1.79 3.818-4 0-.174-.012-.344-.033-.513 1.158-.687 1.943-1.99 1.943-3.484Zm-6.616-3.334-4.334 6.5c-.145.217-.382.334-.625.334-.143 0-.288-.04-.416-.126l-.115-.094-2.415-2.415c-.293-.293-.293-.768 0-1.06s.768-.294 1.06 0l1.77 1.767 3.825-5.74c.23-.345.696-.436 1.04-.207.346.23.44.696.21 1.04Z" />
    </svg>
  );
}

export function IconAppLogo({ className = "w-[32px] h-[32px]" }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none">
      <rect width="32" height="32" rx="8" fill="url(#logoGrad)" />
      <path
        d="M8 22V10l8 6 8-6v12h-3.5V14.5L16 19l-4.5-4.5V22H8Z"
        fill="white"
      />
      <defs>
        <linearGradient id="logoGrad" x1="0" y1="0" x2="32" y2="32">
          <stop stopColor="#6366f1" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function IconXLogo({ className = "w-[30px] h-[30px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}
