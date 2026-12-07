import { supabase } from './supabase';

export type FlightBookingDetails = {
  leg?: 'outbound' | 'return' | 'transfer';
  airline?: string;
  flightNumber?: string;
  originCode?: string;
  originName?: string;
  destinationCode?: string;
  destinationName?: string;
  departureAt?: string;
  arrivalAt?: string;
  checkedBaggage?: string;
  carryOnBaggage?: string;
  seat?: string;
};

export type HotelBookingDetails = {
  address?: string;
  checkInAt?: string;
  checkOutAt?: string;
};

export type TravelBooking = {
  id: string;
  trip_id: string;
  kind: 'flight' | 'hotel';
  title: string;
  reservation_number: string | null;
  notes: string | null;
  details: FlightBookingDetails | HotelBookingDetails;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type SaveTravelBookingInput = {
  tripId: string;
  userId: string;
  kind: TravelBooking['kind'];
  title: string;
  reservationNumber: string;
  notes: string;
  details: TravelBooking['details'];
};

function bookingPayload(input: SaveTravelBookingInput) {
  return {
    kind: input.kind,
    title: input.title.trim(),
    reservation_number: input.reservationNumber.trim() || null,
    notes: input.notes.trim() || null,
    details: input.details,
    updated_at: new Date().toISOString(),
  };
}

export async function listTravelBookings(tripId: string): Promise<TravelBooking[]> {
  const { data, error } = await supabase.from('trip_travel_bookings').select('*').eq('trip_id', tripId).order('created_at');
  if (error) throw error;
  return (data ?? []) as TravelBooking[];
}

export async function createTravelBooking(input: SaveTravelBookingInput): Promise<TravelBooking> {
  const { data, error } = await supabase.from('trip_travel_bookings').insert({
    trip_id: input.tripId,
    created_by: input.userId,
    ...bookingPayload(input),
  }).select().single();
  if (error) throw error;
  return data as TravelBooking;
}

export async function updateTravelBooking(id: string, input: SaveTravelBookingInput): Promise<TravelBooking> {
  const { data, error } = await supabase.from('trip_travel_bookings').update(bookingPayload(input)).eq('id', id).select().single();
  if (error) throw error;
  return data as TravelBooking;
}

export async function deleteTravelBooking(id: string): Promise<void> {
  const { error } = await supabase.from('trip_travel_bookings').delete().eq('id', id);
  if (error) throw error;
}
