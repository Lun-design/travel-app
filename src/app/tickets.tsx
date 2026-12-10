import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { TripModuleLayout, type TripModuleContext } from '@/components/TripModuleLayout';
import { VouchersPanel } from '@/components/VouchersPanel';
import { loadThemeMode } from '@/lib/theme-preference';
import type { ThemeMode } from '@/lib/theme';

function Tickets({ context }: { context: TripModuleContext }) {
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');
  useEffect(() => {
    let active = true;
    void loadThemeMode().then((mode) => { if (active) setThemeMode(mode); });
    return () => { active = false; };
  }, []);

  return <View>
    <VouchersPanel
      tripId={context.tripId}
      userId={context.data.userId}
      items={context.data.items}
      timezone={context.trip.timezone}
      themeMode={themeMode}
      initialVouchers={context.data.vouchers}
      onChanged={context.data.reload}
    />
  </View>;
}

export default function TicketsScreen() {
  return <TripModuleLayout active="tickets" title="預約與票券" eyebrow="TRIP TICKETS">{(context) => <Tickets context={context} />}</TripModuleLayout>;
}
