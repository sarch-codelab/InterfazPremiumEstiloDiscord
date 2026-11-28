import avatarDecorDragon from '../../../img/avatar-decor-dragon.png';

interface AvatarDecorationProps {
  size: number;
}

export function AvatarDecoration({ size }: AvatarDecorationProps) {
  const deco = Math.round(size * 1.15);
  return (
    <img
      src={avatarDecorDragon}
      alt=""
      className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 object-contain pointer-events-none select-none"
      style={{ width: deco, height: deco, maxWidth: 'none', maxHeight: 'none' }}
    />
  );
}
