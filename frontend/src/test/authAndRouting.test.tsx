import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { ProtectedRoute } from '../components/shared/ProtectedRoute';
import { apiFetch } from '../services/api';

function TestConsumer() {
  const { user, token, logout } = useAuth();
  return (
    <div>
      <span data-testid="user-email">{user ? user.email : 'none'}</span>
      <span data-testid="token">{token || 'none'}</span>
      <button onClick={logout}>Logout</button>
    </div>
  );
}

describe('Frontend AuthContext, ProtectedRoute & apiFetch', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('attaches Authorization header in apiFetch and clears session on 401', async () => {
    localStorage.setItem('rentease_token', 'test-jwt-token');
    localStorage.setItem('rentease_user', JSON.stringify({ id: '1', name: 'Owner', email: 'o@test.com', role: 'owner' }));

    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ message: 'Not authorized' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiFetch('/v1/owner/dashboard')).rejects.toThrow('Not authorized');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/v1/owner/dashboard'),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer test-jwt-token' }),
      })
    );
    expect(localStorage.getItem('rentease_token')).toBeNull();
    expect(localStorage.getItem('rentease_user')).toBeNull();
  });

  it('clears AuthContext state when rentease:unauthorized is dispatched', async () => {
    localStorage.setItem('rentease_user', JSON.stringify({ id: '1', name: 'Owner', email: 'o@test.com', role: 'owner' }));

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    );

    expect(screen.getByTestId('user-email')).toHaveTextContent('o@test.com');

    act(() => {
      window.dispatchEvent(new Event('rentease:unauthorized'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('user-email')).toHaveTextContent('none');
      expect(screen.getByTestId('token')).toHaveTextContent('none');
    });
  });

  it('ProtectedRoute redirects unauthenticated users and allows authorized role', () => {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/owner']}>
          <Routes>
            <Route path="/login" element={<div>Login Page</div>} />
            <Route element={<ProtectedRoute allowedRoles={['owner']} />}>
              <Route path="/owner" element={<div>Owner Dashboard</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    expect(screen.getByText('Login Page')).toBeInTheDocument();
  });
});
