-- Up Migration

-- super_admin sits above admin: only a super_admin can create/modify/deactivate another
-- admin-or-super_admin account, or reset that tier's password (see server/src/users/routes.ts).
-- RLS policies are untouched — withAppRole() maps super_admin to the 'admin' app.role string
-- for RLS purposes, so every existing 'admin'-only policy already covers super_admin too.
ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('super_admin', 'admin', 'agent'));

UPDATE users SET role = 'super_admin' WHERE email = 'richmaina0@gmail.com';

-- Down Migration

UPDATE users SET role = 'admin' WHERE role = 'super_admin';
ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'agent'));
