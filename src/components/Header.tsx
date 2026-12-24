import { Plus, UserCheck, LogOut, Sparkles } from 'lucide-react';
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
  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'home', label: 'Home' },
    { id: 'studio', label: 'Fitting Room' },
    { id: 'wardrobe', label: 'My Closet' },
    { id: 'marketplace', label: 'Shop Closets' },
    { id: 'extension', label: 'Extension' },
  ];

  return (
    <header className="site-header">
      <div className="header-inner">
        <button
          id="nav-brand-home"
          className="brand-mark"
          type="button"
          onClick={() => onSelectTab('home')}
          aria-label="ATELIER Home"
        >
          <BrandMark size={28} />
          <span className="brand-wordmark">ATELIER</span>
        </button>

        <nav className="header-nav" aria-label="Primary navigation">
          {navItems.map((item) => (
            <button
              key={item.id}
              id={`nav-tab-${item.id}`}
              type="button"
              className={`nav-tab${activeTab === item.id ? ' active' : ''}`}
              onClick={() => onSelectTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="header-actions">
          <button
            id="btn-header-add-garment"
            type="button"
            className="btn btn-primary btn-sm"
            onClick={onAddGarment}
          >
            <Plus size={13} strokeWidth={2} />
            Add Clothes
          </button>

          <button
            id="btn-header-model"
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onOpenModel}
            title="Manage your saved full-body photo"
          >
            <UserCheck size={13} strokeWidth={1.8} />
            My Photo
          </button>

          <button
            id="btn-header-ai-settings"
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onOpenSettings}
            title="Configure photorealistic AI try-on settings"
            aria-label="AI Setup"
          >
            <Sparkles size={13} strokeWidth={1.7} />
            <span className="ai-setup-label">AI Setup</span>
          </button>

          {user ? (
            <div className="user-pill">
              {user.photoURL ? (
                <img src={user.photoURL} alt={user.displayName || 'Member'} />
              ) : (
                <span className="user-avatar-fallback">
                  {(user.displayName || user.email || 'A')[0].toUpperCase()}
                </span>
              )}
              <span style={{ maxWidth: 92, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.displayName?.split(' ')[0] || 'Member'}
              </span>
              <button
                id="btn-sign-out"
                type="button"
                className="btn-ghost"
                style={{ padding: 2, display: 'inline-flex' }}
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut size={13} />
              </button>
            </div>
          ) : (
            <button
              id="btn-sign-in"
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onSignIn}
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
