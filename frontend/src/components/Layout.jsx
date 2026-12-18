import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { HeartHandshake, Menu, ShieldCheck, User, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export default function Layout() {
  const { isAuthenticated, isAdmin, user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  const navLinks = isAdmin
    ? [
        { to: '/admin/recebimentos', label: 'Recebimentos' },
        { to: '/admin/campanhas', label: 'Campanhas' },
        { to: '/admin/pontos', label: 'Pontos' },
        { to: '/', label: 'Vitrine pública', end: true },
        { to: '/perfil', label: 'Perfil' },
      ]
    : isAuthenticated
      ? [
          { to: '/', label: 'Campanhas', end: true },
          { to: '/minhas-doacoes', label: 'Minhas doações' },
          { to: '/pontos', label: 'Pontos de coleta' },
          { to: '/perfil', label: 'Perfil' },
        ]
      : [
          { to: '/', label: 'Campanhas', end: true },
          { to: '/pontos', label: 'Pontos de coleta' },
          { to: '/entrar', label: 'Entrar' },
          { to: '/cadastro', label: 'Criar conta', cta: true },
        ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="container topbar-inner">
          <Link to={isAdmin ? '/admin/recebimentos' : '/'} className="brand" onClick={closeMenu}>
            <span className="brand-mark">
              <HeartHandshake size={20} />
            </span>
            <span className="brand-text">
              <strong>Rede Solidária</strong>
              <small>Campanhas de Doação</small>
            </span>
          </Link>

          <button
            type="button"
            className="menu-toggle"
            aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>

          <nav className={`nav-links ${menuOpen ? 'open' : ''}`}>
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={closeMenu}
                className={({ isActive }) =>
                  [
                    'nav-link',
                    item.cta ? 'nav-cta' : '',
                    isActive ? 'active' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')
                }
              >
                {item.label}
              </NavLink>
            ))}

            {isAuthenticated && (
              <Link to="/perfil" className="user-pill" onClick={closeMenu}>
                {isAdmin ? <ShieldCheck size={15} /> : <User size={15} />}
                <span>{user?.nome?.split(' ')[0] || 'Conta'}</span>
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="container main-content">
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <span>Rede Solidária — Gestão transparente de campanhas e pontos de coleta.</span>
          <span className="footer-muted">Cada entrega confirmada aproxima a comunidade da meta.</span>
        </div>
      </footer>
    </div>
  );
}
