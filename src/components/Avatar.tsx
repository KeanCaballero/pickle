interface Props {
  avatar: string
  name?: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  ring?: boolean
}

const sizes = {
  sm: 'size-8 text-base',
  md: 'size-11 text-xl',
  lg: 'size-16 text-3xl',
  xl: 'size-24 text-5xl',
}

export function Avatar({ avatar, name, size = 'md', ring }: Props) {
  return (
    <span
      role={name ? 'img' : undefined}
      aria-label={name}
      aria-hidden={name ? undefined : true}
      className={`inline-grid shrink-0 place-items-center rounded-full bg-raised ${sizes[size]} ${
        ring ? 'ring-2 ring-accent ring-offset-2 ring-offset-court' : ''
      }`}
    >
      <span aria-hidden>{avatar}</span>
    </span>
  )
}

export const AVATARS = ['🥒', '🔥', '⚡', '🦊', '🐻', '🦈', '🐸', '🦅', '🌵', '🍋', '🌊', '🚀', '👑', '🎯', '🐢', '🦄']
