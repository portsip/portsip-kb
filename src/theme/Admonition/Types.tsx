import React from 'react';
import clsx from 'clsx';
import type {Props} from '@theme/Admonition';
import {ThemeClassNames} from '@docusaurus/theme-common';

const variants: Record<string, string> = {
  note: 'secondary', secondary: 'secondary', info: 'info', tip: 'success', success: 'success',
  warning: 'warning', important: 'warning', caution: 'warning',
  danger: 'danger', error: 'danger', failure: 'danger', failed: 'danger',
};

function Callout({type, id, className, icon, title, children}: Props): React.JSX.Element {
  return (
    <div id={id} className={clsx(ThemeClassNames.common.admonition,
      ThemeClassNames.common.admonitionType(type), 'alert', 'alert--' + variants[type],
      'kb-callout', 'kb-' + type, className)}>
      <span className={icon ? 'kb-custom-icon' : 'kb-symbol'} aria-hidden="true">{icon}</span>
      <div className="kb-callout-title">{title ?? type[0].toUpperCase() + type.slice(1)}</div>
      <div className="kb-callout-body">{children}</div>
    </div>
  );
}

export default Object.fromEntries(Object.keys(variants).map(type => [type, Callout]));
