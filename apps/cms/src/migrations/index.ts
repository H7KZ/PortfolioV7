import * as migration_20260922_213600_initial from './20260922_213600_initial';
import * as migration_20261029_131241_v7_schema from './20261029_131241_v7_schema';
import * as migration_20261030_212158_v7_copy_fields from './20261030_212158_v7_copy_fields';
import * as migration_20261031_080124 from './20261031_080124';
import * as migration_20261031_081750_blog_copy_labels from './20261031_081750_blog_copy_labels';
import * as migration_20261031_125400_recommendations_url from './20261031_125400_recommendations_url';
import * as migration_20261224_134648_audit_improvements from './20261224_134648_audit_improvements';
import * as migration_20261227_034114_ui_ux from './20261227_034114_ui_ux';
import * as migration_20261227_084148_contact_delivery from './20261227_084148_contact_delivery';
import * as migration_20261227_220138_safe_defaults from './20261227_220138_safe_defaults';
import * as migration_20261227_234843_drop_umami_numbers from './20261227_234843_drop_umami_numbers';
import * as migration_20261231_180011_ai_access from './20261231_180011_ai_access';

export const migrations = [
  {
    up: migration_20260922_213600_initial.up,
    down: migration_20260922_213600_initial.down,
    name: '20260922_213600_initial',
  },
  {
    up: migration_20261029_131241_v7_schema.up,
    down: migration_20261029_131241_v7_schema.down,
    name: '20261029_131241_v7_schema',
  },
  {
    up: migration_20261030_212158_v7_copy_fields.up,
    down: migration_20261030_212158_v7_copy_fields.down,
    name: '20261030_212158_v7_copy_fields',
  },
  {
    up: migration_20261031_080124.up,
    down: migration_20261031_080124.down,
    name: '20261031_080124',
  },
  {
    up: migration_20261031_081750_blog_copy_labels.up,
    down: migration_20261031_081750_blog_copy_labels.down,
    name: '20261031_081750_blog_copy_labels',
  },
  {
    up: migration_20261031_125400_recommendations_url.up,
    down: migration_20261031_125400_recommendations_url.down,
    name: '20261031_125400_recommendations_url',
  },
  {
    up: migration_20261224_134648_audit_improvements.up,
    down: migration_20261224_134648_audit_improvements.down,
    name: '20261224_134648_audit_improvements',
  },
  {
    up: migration_20261227_034114_ui_ux.up,
    down: migration_20261227_034114_ui_ux.down,
    name: '20261227_034114_ui_ux',
  },
  {
    up: migration_20261227_084148_contact_delivery.up,
    down: migration_20261227_084148_contact_delivery.down,
    name: '20261227_084148_contact_delivery',
  },
  {
    up: migration_20261227_220138_safe_defaults.up,
    down: migration_20261227_220138_safe_defaults.down,
    name: '20261227_220138_safe_defaults',
  },
  {
    up: migration_20261227_234843_drop_umami_numbers.up,
    down: migration_20261227_234843_drop_umami_numbers.down,
    name: '20261227_234843_drop_umami_numbers',
  },
  {
    up: migration_20261231_180011_ai_access.up,
    down: migration_20261231_180011_ai_access.down,
    name: '20261231_180011_ai_access'
  },
];
