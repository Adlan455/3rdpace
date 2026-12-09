-- Replace the random picsum photos on the existing events with matching Singapore photos.
-- Photos live in static/img/events/ (credits in credits.json). Safe to re-run. Only image_url changes.
begin;
update events set image_url = '/static/img/events/east-coast-group-meditation.jpg' where title = 'Exam Week Decompress: Guided Meditation';
update events set image_url = '/static/img/events/national-gallery-dbs-gallery.jpg' where title = 'Late Nights at the Gallery';
update events set image_url = '/static/img/events/heartland-chess-game.jpg' where title = 'Board Game Night at SCAPE';
update events set image_url = '/static/img/events/esplanade-concert-hall.jpg' where title = 'Strings and Stories at the Esplanade';
update events set image_url = '/static/img/events/macritchie-lornie-trail.jpg' where title = 'Saturday Morning Trail Run';
update events set image_url = '/static/img/events/wikimania-sg-hackathon.jpg' where title = 'Hack Night: Build with AI';
update events set image_url = '/static/img/events/maxwell-food-centre-stalls.jpg' where title = 'Hawker Crawl: Maxwell Edition';
update events set image_url = '/static/img/events/marina-barrage-green-roof.jpg' where title = 'Sunrise Yoga at Marina Barrage';
update events set image_url = '/static/img/events/singapore-beach-cleanup.jpg' where title = 'Beach Clean-up at East Coast';
update events set image_url = '/static/img/events/capitol-theatre.jpg' where title = 'Southeast Asian Shorts: Film Screening';
update events set image_url = '/static/img/events/sit-punggol-campus.jpg' where title = 'Resume Clinic: One-to-One';
update events set image_url = '/static/img/events/tampines-void-deck.jpg' where title = 'Open Mic: Voices at the Void Deck';
update events set image_url = '/static/img/events/kayaking-jurong-lake.jpg' where title = 'Kayak Clean-up: Punggol Waterway';
update events set image_url = '/static/img/events/gillman-barracks.jpg' where title = 'Singapore Art Week: Opening Walkthrough';
update events set image_url = '/static/img/events/xinmin-climbing-wall.jpg' where title = 'Climbing Intro Session';
update events set image_url = '/static/img/events/smu-talk.jpg' where title = 'AI and Data Careers Panel';
update events set image_url = '/static/img/events/chinatown-chess-game.jpg' where title = 'Board Games and Boba: Freshers Night';
update events set image_url = '/static/img/events/sungei-road-market.jpg' where title = 'Zero-Waste Market';
update events set image_url = '/static/img/events/botanic-gardens-symphony-stage.jpg' where title = 'Jazz at the Botanic Gardens';
update events set image_url = '/static/img/events/national-design-centre.jpg' where title = 'Design Sprint Weekend';
commit;
-- Check: select title, image_url from events where image_url not like '/static/img/events/%';  -- expect 0 rows
