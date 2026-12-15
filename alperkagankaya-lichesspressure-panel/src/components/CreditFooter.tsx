import React from 'react';
import { css } from '@emotion/css';
import { GrafanaTheme2 } from '@grafana/data';
import { useStyles2 } from '@grafana/ui';
import { CREDIT_TEXT } from '../constants';

// Small footer shown at the bottom of the panel on every render.
export const CreditFooter = () => {
  const styles = useStyles2(getStyles);
  return (
    <div className={styles.footer} data-testid="lichess-credit">
      {CREDIT_TEXT}
    </div>
  );
};

const getStyles = (theme: GrafanaTheme2) => ({
  footer: css({
    borderTop: `1px solid ${theme.colors.border.weak}`,
    paddingTop: theme.spacing(0.5),
    color: theme.colors.text.secondary,
    fontSize: theme.typography.bodySmall.fontSize,
    textAlign: 'right',
  }),
});
