import type { LucideIcon } from 'lucide-react';
import type { FC } from 'react';

interface Props {
  icon: LucideIcon;
  label: string;
  /** Pressed state of a toggle; leave out for a plain action */
  active?: boolean;
  disabled?: boolean;
  className?: string;
  onClick: () => void;
}

const IconButton: FC<Props> = ({
  icon: Icon,
  label,
  active,
  disabled,
  className = '',
  onClick,
}) => (
  <button
    type="button"
    className={`clickable-icon ${className}${active ? ' is-active' : ''}`}
    aria-label={label}
    aria-pressed={active}
    disabled={disabled}
    onClick={onClick}
  >
    <Icon className="svg-icon" />
  </button>
);

export default IconButton;
