import type { UserRole } from '../models/User.js';

export type Permission =
  | 'profile:read'
  | 'profile:update'
  | 'properties:read'
  | 'properties:write'
  | 'properties:delete'
  | 'properties:save'
  | 'applications:create'
  | 'applications:read_own'
  | 'applications:review'
  | 'leases:read'
  | 'leases:manage'
  | 'payments:read'
  | 'payments:manage'
  | 'maintenance:create'
  | 'maintenance:manage'
  | 'users:manage'
  | 'dashboard:tenant'
  | 'dashboard:owner'
  | 'dashboard:agent'
  | 'dashboard:admin';

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  tenant: [
    'profile:read',
    'profile:update',
    'properties:read',
    'properties:save',
    'applications:create',
    'applications:read_own',
    'leases:read',
    'payments:read',
    'maintenance:create',
    'dashboard:tenant',
  ],
  owner: [
    'profile:read',
    'profile:update',
    'properties:read',
    'properties:write',
    'properties:delete',
    'applications:review',
    'leases:read',
    'leases:manage',
    'payments:read',
    'payments:manage',
    'maintenance:manage',
    'dashboard:owner',
  ],
  agent: [
    'profile:read',
    'profile:update',
    'properties:read',
    'properties:write',
    'applications:review',
    'leases:read',
    'leases:manage',
    'payments:read',
    'maintenance:manage',
    'dashboard:agent',
  ],
  admin: [
    'profile:read',
    'profile:update',
    'properties:read',
    'properties:write',
    'properties:delete',
    'properties:save',
    'applications:create',
    'applications:read_own',
    'applications:review',
    'leases:read',
    'leases:manage',
    'payments:read',
    'payments:manage',
    'maintenance:create',
    'maintenance:manage',
    'users:manage',
    'dashboard:tenant',
    'dashboard:owner',
    'dashboard:agent',
    'dashboard:admin',
  ],
} as const;

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function hasAllPermissions(role: UserRole, permissions: readonly Permission[]): boolean {
  return permissions.every((permission) => hasPermission(role, permission));
}

export function canAccessUserResource(
  actor: { id: string; role: UserRole },
  targetUserId: string
): boolean {
  return actor.role === 'admin' || actor.id === targetUserId;
}
