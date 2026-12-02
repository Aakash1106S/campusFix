# CampusFix Admin Provisioning

Public registration always creates `STUDENT` profiles.

Administrator provisioning is a controlled server operation. Existing users must be promoted
through the service-role provisioning script or an explicitly approved database maintenance
operation.

The provisioning script supports:

- Creating a verified admin user with a supplied initial password
- Promoting an existing verified user
- Setting `role = 'ADMIN'`
- Setting `is_active = true`

Run the script only from a trusted server environment with the service-role credential.
Never expose the credential in browser code or documentation.
