# Mothbox data in Antenna: demo runbook

Dec 1, 2026 · @jerkusingstupidai

This runbook loads a Mothbot Classify export, with its detections and people's identifications, into an unmodified Antenna running on one Mac. It worked end to end on 2026-12-01 against Antenna's `main` (commit `723e8f67`), with two Tucson nights: 622 photos.

&#91;embedded content: Classify export to Antenna · two paths, one project\]

The photos reach Antenna the normal way, through a storage source and a station sync. Our import script then adds the detections and identifications onto those captures, matching them by file name.

## Once per computer

Do these once; they survive restarts.

1. Install **Docker Desktop** and give it at least 8 GB of memory (Settings → Resources). The Antenna images take about 10 GB of disk.
2. Let the browser and the containers use the same image addresses:

   ```sh
   echo '127.0.0.1 minio django local-files' | sudo tee -a /etc/hosts
   ```

   Without this line, captures sync but every photo shows as a broken image.
3. Get the Antenna code with our helper folder. Our clone is `~/Documents/GitHub/antenna`, on branch `mothbox/local-dev`. The `mothbox/` folder in it holds our scripts; it is not part of Antenna itself and does not change Antenna's code.
4. Bring that branch up to Antenna's current `main` (it has no commits of its own, so nothing is lost):

   ```sh
   cd ~/Documents/GitHub/antenna
   git fetch origin
   git switch mothbox/local-dev && git merge --ff-only origin/main
   ```

## Launch Antenna

One command starts all of Antenna; the first run after a code update rebuilds and updates the database (a few minutes).

```sh
cd ~/Documents/GitHub/antenna
mothbox/antenna-local.sh up      # start, wait until ready
mothbox/antenna-local.sh open    # opens http://localhost:4000
```

Sign in as `antenna@insectai.org` / `localadmin`.

| Command | What it does |
| --- | --- |
| `mothbox/antenna-local.sh status` | Lists the running services |
| `mothbox/antenna-local.sh logs` | Follows Django and the worker logs |
| `mothbox/antenna-local.sh down` | Stops everything; projects and data are kept |

The Django admin is at `http://localhost:8000/admin/` with the same sign-in.

## Export from Classify

Export a few sessions with the full-size photos, then unzip them into a folder that will become the storage bucket.

1. Open the project in Classify. On the home page, open its **⋯** menu and choose **Export zip for a collaborator…**
2. Tick only a few sessions. A whole big project is slow to load into Antenna (all of Tucson is about 118,000 detections); two nights is plenty for a demo.
3. Turn on **Include original full-size source images**. Antenna needs the photos; the records alone are not enough.
4. Press **Export zip…** and save it.
5. Unzip it into its own folder inside a demo folder. The folder name becomes the bucket name, so use only letters, digits, `.`, `_` and `-`:

   ```sh
   mkdir -p ~/AntennaDemo/tucson-demo
   unzip ~/Downloads/<export>.zip -d ~/AntennaDemo/tucson-demo
   ```

The unzipped folder holds `dataset.json`, `02_records/`, `03_classifications/` and the photos in their device and night folders, e.g. `DesertHouse/Cactus/superDorada_2026-08-11/`. The patch crops sit in the same night folders as the photos, which is why the station needs a filter (next section).

## Load it into Antenna

Photos come in through a station sync; detections and identifications come in through our import script. Do the steps in this order.

1. **Serve the demo folder** to Antenna, read-only. It prints the storage settings to type in:

   ```sh
   mothbox/antenna-local.sh photos ~/AntennaDemo
   ```
2. **Create a project** in Antenna. Its id is the number in the page address (`/projects/3/` → 3).
3. **Set the session gap before syncing.** In the Django admin (`http://localhost:8000/admin/main/project/`), open the project and set **Session time gap seconds** to `10800`. Antenna's 2-hour default splits a Mothbox night in two at the 23:59–02:00 pause. This setting is not in Antenna's own settings pages.
4. **Project → Storage → Create new storage:**

   | Field | Value |
   | --- | --- |
   | Name | anything, e.g. `tucsonmb` |
   | Bucket | the unzipped folder's name, e.g. `tucson-demo` |
   | Endpoint URL | `http://local-files:9111` |
   | Access key ID | `local` |
   | Secret access key | `local` |
   | Public base URL | `http://local-files:9111/tucson-demo/` |

   It will say 0 files. That is normal: Antenna counts files only after a station syncs.
5. **Stations → add a station** (not "Default Station", which has no data source). Open it for editing and fill the data-source part:

   | Field | Value |
   | --- | --- |
   | Data source | the storage from step 4 |
   | Subdir | the folder that holds the night folders, e.g. `DesertHouse/Cactus` |
   | Regex | `\d\d-\d\d\.jpg$` |

   The regex keeps only the full-size photos (their names end in a time-zone offset like `-07-00.jpg`) and skips the patch crops (`.pt.jpg`). Without it, a 2-night export brings in about 28,000 patches as captures instead of 622 photos. Use one station per device folder.
6. **Save**, wait for the connection status to turn green, then press **Sync with data source** under **Data source captures** further down the same form. Follow it under **Jobs**.
7. Check that **Captures** and **Sessions** look right (one session per night), then **import the detections and identifications** with the folder and the project id:

   ```sh
   mothbox/antenna-local.sh import ~/AntennaDemo/tucson-demo 3
   ```

   It matches photos to captures by file name. Running it twice adds nothing twice.

## What to show

| Antenna page | What you see |
| --- | --- |
| Sessions | One session per night, timestamps read from the Mothbox file names |
| Captures | The full-size photos, with the Mothbot boxes drawn on them |
| Occurrences | One per detection: the machine prediction (e.g. BioCLIP), plus the person's ID where one was made |
| Taxa | Every taxon used by the machine and the people |

Differences people may ask about:

- **Boxes are upright.** Antenna has no rotated boxes yet, so each Mothbot oriented box arrives as the upright box around it.
- **Non-Target is a taxon** called "Non-Target" in Antenna.
- **Human IDs are filed under the local admin account**, with the comment "Imported from Mothbot Classify; identified by aq" naming the original person.
- **Detections only labelled `creature`** (not yet identified) arrive without an identification.

## If something looks wrong

| What you see | Why | Fix |
| --- | --- | --- |
| Storage says 0 files | Antenna counts files only after a sync | Nothing to fix; sync a station |
| No sync button on the station | It is in the station's edit form, under **Data source captures**, labelled **Sync with data source** | Open the station for editing and scroll down |
| Sync button greyed out | The connection check has not passed | Check Bucket = the folder name, Endpoint `http://local-files:9111`, and that `photos` is serving the demo folder (`status` lists `local-files`) |
| Captures shows 0 | The page is filtered to "Default Station" | Clear the Station filter or pick your station |
| Tens of thousands of captures | Patch crops were synced as photos | Set the station Regex to `\d\d-\d\d\.jpg$` before syncing |
| One night split into two sessions | Session gap still at 2 hours | Set Session time gap seconds to `10800` in the admin |
| Photos show as broken images | `/etc/hosts` lacks the line from setup | Add `127.0.0.1 minio django local-files` |
| Import says photos "not found" | Captures not synced yet, or synced in another project | Sync first; pass the right project id |
