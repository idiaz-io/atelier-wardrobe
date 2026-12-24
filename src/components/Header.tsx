import { motion } from 'framer-motion';
import {
  Compass,
  Grid,
  LogOut,
  Plus,
  Puzzle,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { BrandMark } from './BrandMark';
import type { ActiveTab } from '../types';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onAddGarment: () => void;
  onOpenModel: () => void;
  onOpenSettings: () => void;
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; icon: typeof Sparkles }> = [
  { id: 'studio', label: 'Fitting', icon: Sparkles },
  { id: 'wardrobe', label: 'Closet', icon: Grid },
  { id: 'marketplace', label: 'Discover', icon: Compass },
  { id: 'extension', label: 'Extension', icon: Puzzle },
];

export function Header({
  activeTab,
  onSelectTab,
  onAddGarment,
  onOpenModel,
  onOpenSettings,
  user,
  onSignIn,
  onSignOut,
}: HeaderProps) {
  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          <button
            id="nav-brand-home"
            type="button"
            className="brand-btn"
            onClick={() => onSelectTab('studio')}
            aria-label="ATELIER Fitting Room"
          >
            <BrandMark size={26} />
            <span className="brand-wordmark">ATELIER</span>
          </button>

          <nav className="header-nav-pill" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  id={`nav-tab-${item.id}`}
                  type="button"
                  className={`nav-tab${active ? ' active' : ''}`}
                  onClick={() => onSelectTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-active-pill"
                      className="nav-tab-active-bg"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  )}
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="header-actions">
            <button
              id="btn-header-add-garment"
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onAddGarment}
            >
              <Plus size={13} />
              <span>Scan</span>
            </button>
            <button
              id="btn-header-model"
              type="button"
              className="btn btn-glass btn-sm header-hide-mobile"
              onClick={onOpenModel}
            >
              <UserCheck size={13} />
              <span>Model</span>
            </button>
            <button
              id="btn-header-ai-settings"
              type="button"
              className="btn btn-glass btn-sm"
              onClick={onOpenSettings}
              aria-label="AI Setup"
            >
              <Sparkles size={13} />
              <span className="header-hide-mobile">AI</span>
            </button>

            {user ? (
              <div className="user-pill header-hide-mobile">
                {user.photoURL ? (
                  <img src={user.photoURL} alt={user.displayName || 'Account'} referrerPolicy="no-referrer" />
                ) : (
                  <span className="user-avatar-fallback">
                    {(user.displayName || user.email || 'A').charAt(0).toUpperCase()}
                  </span>
                )}
                <span>{(user.displayName || 'Member').split(' ')[0]}</span>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 24, height: 24, border: 'none', background: 'transparent' }}
                  onClick={onSignOut}
                  aria-label="Sign out"
                >
                  <LogOut size={12} />
                </button>
              </div>
            ) : (
              <button
                id="btn-header-signin"
                type="button"
                className="btn btn-ghost btn-sm header-hide-mobile"
                onClick={onSignIn}
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Frosted Glass Dock */}
      <nav className="mobile-dock" aria-label="Mobile navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={active ? 'active' : ''}
              onClick={() => onSelectTab(item.id)}
            >
              <Icon size={16} strokeWidth={active ? 2 : 1.6} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
