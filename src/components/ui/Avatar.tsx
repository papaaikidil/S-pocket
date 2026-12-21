import type { Profile } from '../../types'

/** Foto profil bila ada, jika tidak huruf awal nama. */
export function Avatar({ profile, className = 'h-12 w-12 text-lg' }: { profile: Pick<Profile, 'name' | 'photo'>; className?: string }) {
  const initial = profile.name.trim().charAt(0).toUpperCase() || 'S'
  if (profile.photo) {
    return <img src={profile.photo} alt="" className={`shrink-0 rounded-full object-cover ${className}`} draggable={false} />
  }
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary-soft to-primary font-bold text-white ${className}`}>
      {initial}
    </span>
  )
}
