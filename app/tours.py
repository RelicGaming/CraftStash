"""Guided tours: a spotlight that walks through the real buttons of a page, one note at a time.

The welcome tour starts by itself on a person's first sign-in and comes back at each sign-in until they finish it or
choose "Don't show again". Every page has a ? button in the top bar for its own tour. A step points at an element by a
simple selector (#id, .class, tag.class or [data-tour=name]); steps whose element isn't on the page (an empty list, a
button only editors see) are skipped, and a step with no selector is a note in the middle of the screen.
"""
import json
from flask import g, jsonify, request, session
from core import app, db, uid

S = lambda el, title, text: {"el": el, "title": title, "text": text}

WELCOME = [
    S(None, "Welcome to Craft Stash", "A quick look around: where your supplies go, how projects use them, and what to buy. "
      "It takes about a minute. Use the arrow keys or the buttons, and Esc to stop."),
    S("[data-tour=nav-collections]", "Collections", "Your supplies live here. Make one collection per craft (Knitting, "
      "Embroidery...). Inside are material types like Yarn or Floss, and inside those your items with their stock."),
    S("[data-tour=new-collection]", "Start a collection", "Type a name and create it. Ready-made types (yarn, floss, fabric, "
      "beads...) set up their fields for you."),
    S("[data-tour=nav-projects]", "Projects", "Plan what you'll make. A project reserves the supplies it needs, holds its "
      "steps, photos and pattern files, and keeps ideas you import from Pinterest or any web page."),
    S("[data-tour=nav-shopping]", "Shopping", "Everything that's out, low, or short for a project, in one list. The "
      "wishlist next to it keeps things you'd like, with shops and prices."),
    S("[data-tour=nav-tools]", "Tools", "The pixel pattern maker turns a picture into a cross-stitch, bead or diamond "
      "painting chart, and checks it against what you own."),
    S("[data-tour=nav-search]", "Search", "Find anything across all your collections and projects."),
    S("[data-tour=me]", "Your account", "Change your password, the app's colours, and API tokens for Home Assistant. "
      "Admins also find users and backups here."),
    S("[data-tour=help]", "Help on every page", "Press ? on any page for a tour of just that page. That's it: have fun!"),
]

TOURS = {
    "home": [
        S(".page-head h1", "Your collections", "Each tile is a collection, with its colours along the top and how many items it holds."),
        S("[data-tour=search-all]", "Search everything", "Looks through every collection and project, including custom fields."),
        S("a.tile", "Open a collection", "Tap a collection to see its types and items."),
        S("[data-tour=new-collection]", "New collection", "One per craft works well. You can share a collection later."),
        S("[data-tour=shared]", "Shared with you", "Collections other people share with you, view-only or with edit rights."),
    ],
    "pool": [
        S(".page-head", "This collection", "Its name, the activity history (with undo), and More: import or export CSV, "
          "and tools set up with these colours."),
        S("[data-tour=pool-search]", "Search and sort", "Search names, colours, notes and fields. Label:value searches one field, like Width:150."),
        S("details.type", "Material types", "Each type has its own unit and fields. Tap its title to fold it away."),
        S("[data-tour=add-item]", "Add an item", "Name, colour swatch or photo, how many you have, where it's kept, and a low-stock level."),
        S("[data-tour=from-catalogue]", "From a catalogue", "Tick the DMC flosses or beads you own and they're added with number, name, family and swatch."),
        S("[data-tour=edit-type]", "Edit the type", "Rename it, change its unit, and add fields like Weight or Fibre."),
        S("div.item", "An item", "Its swatch, details, where it's stored and how much is in stock. Low, short or reserved shows in colour."),
        S("details.adjust", "Use or add stock", "Use some, add some, or move stock between storage places, without opening the item."),
        S("[data-tour=new-type]", "Another type", "Add a material type, from the ready-made list or your own."),
        S("[data-tour=cover]", "Cover picture", "A picture for this collection, shown on the Collections page and at the top here."),
        S("[data-tour=sharing]", "Sharing", "Let someone view this collection or edit it. Editors can use its stock in their projects."),
    ],
    "item_new": [
        S("[data-tour=item-name]", "Name and colour", "A name, a colour name and a variant (like 4 ply). The swatch is what pattern charts match against."),
        S("[data-tour=item-photo]", "Photo first", "Snap a photo and the swatch colour is suggested from it."),
        S("[data-tour=item-stock]", "Stock", "How much you have now, and the level that counts as low: at or below it, it goes on the shopping list."),
        S("[data-tour=item-places]", "Storage places", "The main location, and more places if it's split between boxes."),
        S("[data-tour=item-save]", "Save", "Save, or save and add another of the same type."),
    ],
    "catalogue_add": [
        S("[data-tour=cat-choose]", "Choose a catalogue", "DMC floss, DMC diamond drills, or Perler, Hama and Artkal beads."),
        S("[data-tour=cat-tools]", "Find colours", "Search by number or name, and set one storage place for everything you add."),
        S(".cat-fams", "Colour families", "Show just the reds, blues and so on, or only the ones you've ticked."),
        S(".cat-list", "Tick what you have", "Tick a colour and enter how many. Colours already in your stash say In stash and aren't added twice."),
        S("[data-tour=cat-add]", "Add them", "Each becomes an item, ready for the pattern maker to match by number."),
    ],
    "type_fields": [
        S(".page-head", "A material type", "Its name and unit (skeins, metres, grams...)."),
        S("[data-tour=fields]", "Custom fields", "Text, number or dropdown fields show on every item of this type and can be searched."),
    ],
    "import_csv": [
        S("[data-tour=csv-template]", "Start from the template", "Download it, fill it in a spreadsheet, and keep the header row."),
        S("[data-tour=csv-form]", "Import", "Check only first to see what would change, then import for real."),
    ],
    "activity": [S(".page-head", "Activity", "Every stock change in this collection, newest first. Undo puts a change back.")],
    "projects": [
        S(".page-head", "Projects", "New project, from a template, or import an idea from a link or a whole Pinterest board."),
        S("[data-tour=import-link]", "Import ideas", "Paste a link (or Share it from your phone) and it becomes an idea with its picture."),
        S("form.filters", "Find and group", "Search, filter by status, tag or collection, and group or sort. The address keeps the filter, so you can bookmark it."),
        S("a.tile", "A project", "Its cover, status and tags. Open it for materials, steps and files."),
    ],
    "project": [
        S(".page-head", "This project", "Change its status, finish it, duplicate it or save it as a template."),
        S("[data-tour=materials]", "Materials", "Assign items from your stash. They're reserved for this project; anything short goes on the shopping list."),
        S("[data-tour=project-wishes]", "Still to buy", "Wishes for this project, so you know what's missing."),
        S("#steps", "Steps", "Numbered steps with up to 6 photos each. Reorder them as you go."),
        S("[data-tour=files]", "Files", "Attach patterns and guides (PDF, pictures). They count towards your storage."),
    ],
    "finish": [S(".page-head", "Finish the project", "Enter how much of each material you really used. Only that comes out of your stock.")],
    "shopping": [
        S("[data-tour=shop-tabs]", "Shopping and wishlist", "What you need to buy, and what you'd like to."),
        S("#restock", "The list", "Out of stock, low, or short for a project. Enter what you bought."),
        S("#fill", "Suggested amounts", "Fills in enough to get back above each low level and cover your projects."),
        S("#copy", "Copy the list", "Copies it as text for a message or notes app."),
    ],
    "wishlist": [
        S("[data-tour=shop-tabs]", "Wishlist", "Things you'd like, next to what you need."),
        S("[data-tour=add-wish]", "Add a wish", "A photo, the shop and price. Add more shops later to compare."),
        S("section.panel", "Your wishes", "Cheapest price first. Open one to add shops or mark it bought."),
    ],
    "wish": [
        S(".page-head", "A wish", "What it is, what it's for, and its photo."),
        S("#shops", "Shops", "Every place you've seen it, with prices and links. The cheapest is marked."),
        S("#bought", "Bought it?", "Turns it into stock: added to the item it watches, or a new item in the type you pick."),
    ],
    "wish_new": [S("[data-tour=wish-form]", "Add a wish", "Only the name is needed. A shop, price or link adds its first sighting.")],
    "tools": [
        S("a.tile", "Pixel pattern maker", "Turn a picture into a chart for cross-stitch, fuse beads, diamond painting or colourwork."),
        S("[data-tour=patterns]", "Your patterns", "Saved patterns. Open one to change it, print it or make a project."),
    ],
    "pattern_new": [
        S("[data-tour=pattern-picture]", "The picture", "A photo, drawing or pixel art. Transparent parts stay unstitched."),
        S("[data-tour=pattern-craft]", "Craft", "What a cell is, and how amounts are worked out."),
        S("[data-tour=pattern-colours]", "Colours", "From a catalogue, your own stash, or any colours. Then how many to use."),
        S("[data-tour=pattern-make]", "Make it", "You can change any setting afterwards and make it again."),
    ],
    "pattern": [
        S("[data-tour=chart]", "The chart", "Colours, symbols or both. Zoom in to count stitches."),
        S("[data-tour=legend]", "Colours you need", "Each colour with how much you need, what you have and what to buy."),
        S("[data-tour=pattern-actions]", "Print or make a project", "A PDF to print, or a project that reserves your colours and lists the rest."),
    ],
    "link_import": [
        S("[data-tour=link-form]", "Import a link", "A Pinterest pin, a pin.it link or any page. It becomes an idea (or a wish) with its picture."),
        S("[data-tour=board-link]", "Whole boards", "Pick pins from a public Pinterest board instead."),
    ],
    "board_import": [S("form.panel", "A Pinterest board", "Paste the board's link, then tick the pins to keep. Ones you've imported are skipped.")],
    "search": [S("[data-tour=search-box]", "Search", "Every collection and project you can see, including custom fields. Use Label:value for one field.")],
    "account": [
        S("[data-tour=password]", "Password", "Change it here. Other devices are signed out."),
        S("#sso", "Single sign-on", "Link your account to your organisation's sign-in, when the admin has set it up."),
        S("#api", "API tokens", "For Home Assistant and scripts. Read-only, or allowed to change stock."),
    ],
    "appearance": [
        S("[data-tour=themes]", "Themes", "Pick a ready-made look."),
        S("#custom", "Your own colours", "Background, cards, text and accent, and the corner style."),
    ],
    "admin": [
        S("[data-tour=users]", "Users", "Reset passwords, make admins, disable or delete accounts."),
        S("[data-tour=admin-settings]", "Settings", "Create users, open or close sign-up, and the currency symbol."),
        S("[data-tour=backup]", "Backups", "Download a full backup (database and files). Daily database snapshots are kept too."),
        S("[data-tour=selftest]", "Self-test", "Runs every feature against a temporary copy, to check an install or upgrade."),
    ],
}
TOURS["home"] += WELCOME[3:]     # the home page's ? also walks through the rest of the app, like the welcome tour
for a, b in (("item_edit", "item_new"), ("wish_edit", "wish_new"), ("selftest_page", "admin")): TOURS.setdefault(a, TOURS[b])

def state(user=None):
    u = user or g.user
    try: return json.loads(u["tours"] or "{}") if u else {}
    except (ValueError, TypeError): return {}

@app.context_processor
def tour_ctx():
    if not getattr(g, "user", None) or request.endpoint in (None, "static"): return {}
    page = TOURS.get(request.endpoint)
    auto = None
    if request.endpoint == "home" and state().get("welcome") not in ("done", "never") and not session.get("welcome_shown"):
        auto = "welcome"; session["welcome_shown"] = True        # once a sign-in; signing in again clears the session
    data = {"page": page or WELCOME, "pageName": request.endpoint if page else "welcome", "welcome": WELCOME, "auto": auto}
    return {"tour_json": json.dumps(data)}       # goes in an attribute, so Jinja escapes it

@app.post("/tours")
def tour_done():
    """Record how a tour ended: done (finished), later (closed: the welcome tour comes back next sign-in) or never."""
    name, status = request.form.get("name", ""), request.form.get("status", "")
    if name not in TOURS and name != "welcome" or status not in ("done", "later", "never"): return jsonify(ok=False), 400
    t = state()
    if not (status == "later" and t.get(name) in ("done", "never")): t[name] = status   # closing a replay keeps "done"
    db().execute("UPDATE users SET tours=? WHERE id=?", (json.dumps(t), uid())); db().commit()
    return jsonify(ok=True)
