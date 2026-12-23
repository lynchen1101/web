import type { GlobalThemeOverrides } from 'naive-ui'

export const themeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#3568EF',
    primaryColorHover: '#507FF7',
    primaryColorPressed: '#2756CB',
    primaryColorSuppl: '#3568EF',
    borderRadius: '7px',
    fontFamily: '"Segoe UI", "Microsoft YaHei", sans-serif',
    fontSize: '13px',
    fontSizeSmall: '12px',
    fontSizeMedium: '13px',
    heightSmall: '24px',
    heightMedium: '28px',
    heightLarge: '32px',
  },
  Button: {
    heightMedium: '28px',
    fontSizeMedium: '13px',
    paddingMedium: '0 10px',
  },
  Input: {
    heightMedium: '28px',
    fontSizeMedium: '13px',
  },
  InternalSelection: {
    heightMedium: '28px',
    fontSizeMedium: '13px',
  },
}
