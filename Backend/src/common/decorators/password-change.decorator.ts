import { SetMetadata } from '@nestjs/common';

export const ALLOWED_PASSWORD_CHANGE_KEY = 'allowedWhilePasswordChangeRequired';
export const AllowedWhilePasswordChangeRequired = () => SetMetadata(ALLOWED_PASSWORD_CHANGE_KEY, true);
