-- Ephemeral PostgreSQL integration test for the Trip Detail migration.
-- Runs only against a disposable GitHub Actions PostgreSQL service, never CRM Supabase.

DO $$
DECLARE
  expected_columns text[] := ARRAY[
    'fare','fare_all_in','tolls','toll_hits','paid','paid_at','payment_method',
    'pay_ref','pay_via','receipt_choice','cash_tendered','cash_change','stage',
    'wait_minutes','tip_amount','luggage_count','pickup_latitude','pickup_longitude',
    'dropoff_latitude','dropoff_longitude','flight_status','flight_landed_at','arrived_at'
  ];
  actual_count integer;
  missing_columns text[];
BEGIN
  SELECT count(*) INTO actual_count
  FROM information_schema.columns
  WHERE table_schema='public' AND table_name='crm_reservations'
    AND column_name = ANY(expected_columns);

  IF actual_count <> cardinality(expected_columns) THEN
    SELECT array_agg(expected.column_name) INTO missing_columns
    FROM unnest(expected_columns) AS expected(column_name)
    WHERE NOT EXISTS (
      SELECT 1 FROM information_schema.columns c
      WHERE c.table_schema='public' AND c.table_name='crm_reservations'
        AND c.column_name=expected.column_name
    );
    RAISE EXCEPTION 'Expected 23 Trip Detail columns; found %, missing %', actual_count, missing_columns;
  END IF;
END $$;

-- Legacy records must remain valid with all new fields NULL.
INSERT INTO public.crm_reservations (id)
VALUES ('00000000-0000-4000-8000-000000000001');

-- A synthetic record must accept and retain the complete Trip Detail field set.
INSERT INTO public.crm_reservations (
  id, fare, fare_all_in, tolls, toll_hits, paid, paid_at, payment_method,
  pay_ref, pay_via, receipt_choice, cash_tendered, cash_change, stage,
  wait_minutes, tip_amount, luggage_count, pickup_latitude, pickup_longitude,
  dropoff_latitude, dropoff_longitude, flight_status, flight_landed_at, arrived_at
) VALUES (
  '00000000-0000-4000-8000-000000000002',
  125.50, true, 8.75, ARRAY['synthetic-toll-1'], true,
  '2026-11-30T18:00:00Z', 'cash', 'synthetic-ref', 'manual', 'print',
  140.00, 14.50, 'arrived', '12', 20.00, 3, 40.7128, -74.0060,
  40.7580, -73.9855, 'landed', '2026-11-30T17:45:00Z',
  '2026-11-30T18:10:00Z'
);

DO $$
DECLARE
  legacy_count integer;
  synthetic_count integer;
BEGIN
  SELECT count(*) INTO legacy_count
  FROM public.crm_reservations
  WHERE id='00000000-0000-4000-8000-000000000001'
    AND fare IS NULL AND tip_amount IS NULL AND luggage_count IS NULL
    AND pickup_latitude IS NULL AND flight_status IS NULL AND arrived_at IS NULL;

  SELECT count(*) INTO synthetic_count
  FROM public.crm_reservations
  WHERE id='00000000-0000-4000-8000-000000000002'
    AND fare=125.50 AND fare_all_in=true AND tolls=8.75
    AND toll_hits=ARRAY['synthetic-toll-1'] AND paid=true
    AND payment_method='cash' AND cash_tendered=140.00 AND cash_change=14.50
    AND stage='arrived' AND tip_amount=20.00 AND luggage_count=3
    AND pickup_latitude=40.7128 AND pickup_longitude=-74.0060
    AND dropoff_latitude=40.7580 AND dropoff_longitude=-73.9855
    AND flight_status='landed'
    AND flight_landed_at='2026-11-30T17:45:00Z'::timestamptz
    AND arrived_at='2026-11-30T18:10:00Z'::timestamptz;

  IF legacy_count <> 1 THEN
    RAISE EXCEPTION 'Legacy NULL compatibility test failed';
  END IF;
  IF synthetic_count <> 1 THEN
    RAISE EXCEPTION 'Synthetic Trip Detail persistence test failed';
  END IF;
END $$;

-- New writes must be rejected for out-of-range coordinates and negative amounts/counts.
DO $$
BEGIN
  BEGIN
    INSERT INTO public.crm_reservations (id, pickup_latitude)
    VALUES ('00000000-0000-4000-8000-000000000011', 91);
    RAISE EXCEPTION 'Expected pickup latitude constraint to reject 91';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  BEGIN
    INSERT INTO public.crm_reservations (id, tip_amount)
    VALUES ('00000000-0000-4000-8000-000000000012', -0.01);
    RAISE EXCEPTION 'Expected tip constraint to reject negative amount';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  BEGIN
    INSERT INTO public.crm_reservations (id, luggage_count)
    VALUES ('00000000-0000-4000-8000-000000000013', -1);
    RAISE EXCEPTION 'Expected luggage constraint to reject negative count';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END $$;

SELECT 'Trip Detail PostgreSQL integration tests passed' AS result;
