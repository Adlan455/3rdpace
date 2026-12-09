# 3rdpace

#####business rules####

Interest match: 0.35 − 0.15 × explore, Overlap of event tags and the user's interests (Jaccard)

Size and atmosphere fit: 0.20, Average of (1 − size gap) and (1 − energy gap); sizes map to 0/ 0.5 / 1

Goal match: 0.15, 1 if any event purpose is one of the user's goals, else 0

Timing: 0.15, 1 if the event's slot (weekday day, weekday evening, weekend) is in free_slots, else 0.3

Nearby: 0.15, 1 − distance ÷ 20 km, never below 0 

Something new: 0.15, × explore 1 if the event shares no tags with the user's interests, else 0

