-- Sample data. Restaurants are made up. Positions come from OpenStreetMap
-- (© OpenStreetMap contributors, ODbL) and still need a check by someone on campus.

insert into public.campus_locations (name, kind, lat, lng) values
  ('Ashok Bhawan', 'Hostel', 28.36137, 75.59054),
  ('Bhagirath Bhawan', 'Hostel', 28.36126, 75.58975),
  ('Budh Bhawan', 'Hostel', 28.36078, 75.5863),
  ('C.V. Raman Bhawan', 'Hostel', 28.36167, 75.5914),
  ('Gandhi Bhawan', 'Hostel', 28.36111, 75.58871),
  ('Krishna Bhawan', 'Hostel', 28.36265, 75.58842),
  ('Malviya Bhawan A', 'Hostel', 28.36202, 75.58516),
  ('Malviya Bhawan B', 'Hostel', 28.36194, 75.58458),
  ('Meera Bhawan', 'Hostel', 28.35741, 75.58554),
  ('Ram Bhawan', 'Hostel', 28.36229, 75.58604),
  ('Rana Pratap Bhawan', 'Hostel', 28.36289, 75.59018),
  ('Shankar Bhawan', 'Hostel', 28.35989, 75.58893),
  ('Srinivas Ramanujan Bhawan', 'Hostel', 28.36589, 75.58683),
  ('Vishwakarma Bhawan', 'Hostel', 28.36281, 75.58953),
  ('Vyas Bhawan', 'Hostel', 28.35835, 75.58919),
  ('Clock Tower', 'Campus spot', 28.36404, 75.58694),
  ('Library', 'Campus spot', 28.3655, 75.58922),
  ('Lecture Theatre Complex', 'Campus spot', 28.36517, 75.59022),
  ('New Academic Block', 'Campus spot', 28.36211, 75.58733),
  ('Student Activity Centre (SAC)', 'Campus spot', 28.36074, 75.58535),
  ('Workshop', 'Campus spot', 28.36368, 75.58946),
  ('Rakesh Verma Convention Centre', 'Campus spot', 28.36047, 75.59135)
on conflict (name) do nothing;

with v as (insert into public.vendors (name, serves, art, color, is_pure_veg, eta_min, eta_max, is_open)
  values ('Tawa Junction', 'Parathas, rolls, chai', 'paratha', '#f7b21b', false, 20, 30, true) returning id)
insert into public.menu_items (vendor_id, name, category, price_paise, is_veg, art)
select v.id, i.* from v, (values
  ('Aloo paratha', 'Parathas', 6000, true, 'paratha'),
  ('Paneer paratha', 'Parathas', 8000, true, 'paratha'),
  ('Paneer roll', 'Rolls', 9000, true, 'roll'),
  ('Egg roll', 'Rolls', 7000, false, 'roll'),
  ('Masala chai', 'Drinks', 1500, true, 'chai')
) as i;

with v as (insert into public.vendors (name, serves, art, color, is_pure_veg, eta_min, eta_max, is_open)
  values ('Dosa Dispatch', 'Dosa, idli, filter coffee', 'dosa', '#8fbf6a', true, 25, 35, true) returning id)
insert into public.menu_items (vendor_id, name, category, price_paise, is_veg, art)
select v.id, i.* from v, (values
  ('Plain dosa', 'Dosa', 6000, true, 'dosa'),
  ('Masala dosa', 'Dosa', 8000, true, 'dosa'),
  ('Idli sambar', 'Idli', 5000, true, null::text),
  ('Filter coffee', 'Drinks', 2500, true, 'chai')
) as i;

with v as (insert into public.vendors (name, serves, art, color, is_pure_veg, eta_min, eta_max, is_open)
  values ('Dune Pizza Co.', 'Pizza, burgers, fries', 'pizza', '#ef7d57', false, 30, 40, true) returning id)
insert into public.menu_items (vendor_id, name, category, price_paise, is_veg, art)
select v.id, i.* from v, (values
  ('Margherita pizza', 'Pizza', 14000, true, 'pizza'),
  ('Farmhouse pizza', 'Pizza', 19000, true, 'pizza'),
  ('Veg burger', 'Burgers', 7000, true, 'burger'),
  ('Crispy chicken burger', 'Burgers', 11000, false, 'burger')
) as i;

with v as (insert into public.vendors (name, serves, art, color, is_pure_veg, eta_min, eta_max, is_open)
  values ('Wok This Way', 'Noodles, momos, fried rice', 'noodles', '#6fb3b8', false, 25, 35, true) returning id)
insert into public.menu_items (vendor_id, name, category, price_paise, is_veg, art)
select v.id, i.* from v, (values
  ('Veg hakka noodles', 'Noodles', 9000, true, 'noodles'),
  ('Chicken noodles', 'Noodles', 12000, false, 'noodles'),
  ('Veg momos', 'Momos', 7000, true, null::text),
  ('Chicken fried rice', 'Rice', 13000, false, 'biryani')
) as i;

with v as (insert into public.vendors (name, serves, art, color, is_pure_veg, eta_min, eta_max, is_open)
  values ('Handi House', 'Biryani, thali, curries', 'biryani', '#e3a0a8', false, 35, 45, false) returning id)
insert into public.menu_items (vendor_id, name, category, price_paise, is_veg, art)
select v.id, i.* from v, (values
  ('Chicken biryani', 'Biryani', 16000, false, 'biryani'),
  ('Veg biryani', 'Biryani', 12000, true, 'biryani'),
  ('Veg thali', 'Thali', 11000, true, null::text)
) as i;
