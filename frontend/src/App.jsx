import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import Layout from './components/Layout';
import { GuestOnlyRoute, ProtectedRoute } from './components/ProtectedRoute';

import CampanhasPage from './pages/CampanhasPage';
import CampanhaDetailPage from './pages/CampanhaDetailPage';
import PontosPage from './pages/PontosPage';
import DoacaoFormPage from './pages/DoacaoFormPage';
import MinhasDoacoesPage from './pages/MinhasDoacoesPage';

import CadastroPage from './pages/auth/CadastroPage';
import LoginPage from './pages/auth/LoginPage';
import PerfilPage from './pages/auth/PerfilPage';
import AlterarSenhaPage from './pages/auth/AlterarSenhaPage';

import AdminRecebimentosPage from './pages/admin/AdminRecebimentosPage';
import AdminCampanhasPage from './pages/admin/AdminCampanhasPage';
import AdminCampanhaFormPage from './pages/admin/AdminCampanhaFormPage';
import AdminPontosPage from './pages/admin/AdminPontosPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            {/* Públicas (V1-V3) */}
            <Route path="/" element={<CampanhasPage />} />
            <Route path="/campanhas/:id" element={<CampanhaDetailPage />} />
            <Route path="/pontos" element={<PontosPage />} />

            {/* Visitantes (E1, E2) */}
            <Route
              path="/cadastro"
              element={
                <GuestOnlyRoute>
                  <CadastroPage />
                </GuestOnlyRoute>
              }
            />
            <Route
              path="/entrar"
              element={
                <GuestOnlyRoute>
                  <LoginPage />
                </GuestOnlyRoute>
              }
            />

            {/* Logado (E3, E4, D1, D2) */}
            <Route
              path="/perfil"
              element={
                <ProtectedRoute>
                  <PerfilPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/alterar-senha"
              element={
                <ProtectedRoute>
                  <AlterarSenhaPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/campanhas/:id/doar"
              element={
                <ProtectedRoute>
                  <DoacaoFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/doacoes/:doacaoId/editar"
              element={
                <ProtectedRoute>
                  <DoacaoFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/minhas-doacoes"
              element={
                <ProtectedRoute>
                  <MinhasDoacoesPage />
                </ProtectedRoute>
              }
            />

            {/* Administrador (A1-A4) */}
            <Route
              path="/admin/recebimentos"
              element={
                <ProtectedRoute requireAdmin>
                  <AdminRecebimentosPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/campanhas"
              element={
                <ProtectedRoute requireAdmin>
                  <AdminCampanhasPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/campanhas/nova"
              element={
                <ProtectedRoute requireAdmin>
                  <AdminCampanhaFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/campanhas/:id/editar"
              element={
                <ProtectedRoute requireAdmin>
                  <AdminCampanhaFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/pontos"
              element={
                <ProtectedRoute requireAdmin>
                  <AdminPontosPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
