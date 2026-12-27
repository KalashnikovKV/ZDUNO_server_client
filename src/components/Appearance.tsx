import { useState } from 'react';
import { chooseMode, MODES, storedMode, type Mode } from '../lib/mode';
import { ChoiceBubbles } from '../ui/ChoiceBubbles';

/** Light or dark for this device only; System follows the device setting. */
export function Appearance() {
  const [mode, setMode] = useState<Mode>(storedMode);
  return (
    <section aria-labelledby="appearance-title" className="border-t border-line py-7">
      <h2 id="appearance-title" className="mb-2 text-2xl">
        Appearance
      </h2>
      <p id="appearance-hint" className="mb-3 max-w-prose text-ink-soft">
        Only on this device. System follows the light or dark setting of the device.
      </p>
      <ChoiceBubbles
        legend="Appearance"
        hideLegend
        value={mode}
        options={MODES}
        onChange={(next) => {
          setMode(next);
          chooseMode(next);
        }}
      />
    </section>
  );
}
