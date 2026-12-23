import { defineModule } from '@tuxos/sdk';
import { manifest } from './manifest';
export { manifest } from './manifest';
export const everyday = defineModule({ manifest, activate() {} });
export default everyday;
