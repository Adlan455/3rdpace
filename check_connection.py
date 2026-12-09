import os
from dotenv import load_dotenv
from supabase import create_client

load_dotenv()
url, key = os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"]
print("project:", url)

sb = create_client(url, key)
res = sb.table("events").select("id,title,start_at").order("start_at").limit(3).execute()
print("rows:", len(res.data))
for row in res.data:
    print(" -", row["title"], row["start_at"])
