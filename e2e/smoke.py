import asyncio, re, json, sys
from playwright.async_api import async_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5173"
IG = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101"
results = []
def check(name, ok, info=""):
    results.append((name, bool(ok), info)); print(("PASS " if ok else "FAIL ") + name + (f"  [{info}]" if info and not ok else ""), flush=True)

async def page(ctx, errs):
    pg = await ctx.new_page()
    pg.on("console", lambda m: errs.append(f"{pg.url} :: {m.text}") if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append(f"{pg.url} :: PAGEERROR {e}"))
    return pg

async def no_overflow(pg):
    return await pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, locale="bg-BG", timezone_id="Europe/London")
        writes = []
        async def block_writes(route):
            r = route.request
            if r.method in ("POST", "PATCH", "DELETE") and "/rest/v1/" in r.url and "/rpc/get_busy" not in r.url:
                writes.append(r.url); await route.fulfill(status=201, body="")
            elif "/api/public/new-booking" in r.url:
                writes.append(r.url); await route.fulfill(status=200, body='{"sent":0}', content_type="application/json")
            else:
                await route.continue_()
        await ctx.route("**/*", block_writes)
        errs = []
        pg = await page(ctx, errs)

        # 1. Home + demo + filters + search + map
        await pg.goto(BASE + "/?demo=0", wait_until="networkidle")
        check("Главна: зарежда се", await pg.locator("h1:has-text('Запиши час онлайн')").count() == 1)
        check("Главна: без демо салони показва „скоро“ и бутон „Виж демо“", await pg.locator("text=Виж демо").count() == 1)
        await pg.click("text=Виж демо"); await pg.wait_for_timeout(500)
        cards = await pg.locator("a[href^='/book/demo-']").count()
        check("Демо режим: показва 4 салона", cards == 4, str(cards))
        check("Главна: без хоризонтално превъртане на телефон", await no_overflow(pg))
        await pg.click("button.chip:has-text('Фризьори')"); await pg.wait_for_timeout(300)
        check("Филтър „Фризьори“: 1 салон", await pg.locator("a[href^='/book/demo-']").count() == 1)
        await pg.click("button.chip:has-text('Всички')")
        await pg.fill("input[type=search]", "маникюр"); await pg.wait_for_timeout(300)
        n = await pg.locator("a[href^='/book/demo-']").count()
        check("Търсене по услуга „маникюр“ намира салона за маникюр", n == 1, str(n))
        await pg.fill("input[type=search]", "")
        await pg.click("button:has-text('Карта')"); await pg.wait_for_timeout(2500)
        pins = await pg.locator(".map-pin").count()
        check("Карта: 4 пина", pins == 4, str(pins))

        # 2. Booking flow (visitor's phone in London time — booking must still be Sofia time)
        await pg.goto(BASE + "/book/demo-center", wait_until="networkidle")
        check("Салон: заглавие и цени в евро", await pg.locator("text=€").count() > 0)
        check("Салон: без хоризонтално превъртане", await no_overflow(pg))
        await pg.click("text=Мъжко подстригване")
        await pg.click("text=Без предпочитание")
        await pg.click("button[role=option]:has-text('Утре')"); await pg.wait_for_timeout(1500)
        free = pg.locator("button.slot:not([disabled])", has_text=re.compile(r"^\d\d:\d\d$"))
        nfree = await free.count()
        check("Резервация: има свободни часове утре", nfree > 0, str(nfree))
        slot = await free.first.inner_text()
        await free.first.click(force=True)
        await pg.fill("input[placeholder='Твоето име']", "Тест Е2Е")
        await pg.fill("input[type=tel]", "12345")
        check("Резервация: грешен телефон спира бутона", await pg.locator("button:has-text('Запази час')").is_disabled())
        await pg.fill("input[type=tel]", "+359 88 812 3456")
        await pg.click("button:has-text('Запази час')")
        await pg.wait_for_selector("text=Часът е запазен", timeout=15000)
        check("Резервация: екран „Часът е запазен“", True)
        body = [w for w in writes if "/rest/v1/appointments" in w]
        check("Резервация: опит за запис в базата (прихванат, не е записан)", len(body) >= 1)
        href = await pg.get_attribute("a:has-text('Напомни ми')", "href")
        check("„Напомни ми“ сочи към календарен файл", href and "/api/public/calendar" in href, str(href))
        m = re.search(r"start=([^&]+)", href or "")
        from urllib.parse import unquote
        start = unquote(m.group(1)) if m else ""
        hh, mm = map(int, slot.split(":"))
        utc_h = (hh - 2) % 24
        check("Часът се записва по София, дори телефонът да е в Лондон", f"T{utc_h:02d}:{mm:02d}" in start, f"slot {slot} -> {start}")

        bid = re.search(r"b=([0-9a-f-]{36})", href or "")
        check("„Напомни ми“ носи линк за отказ", bool(bid), str(href))
        cancel_link = await pg.get_attribute("a:has-text('Откажи часа')", "href")
        check("Екран след резервация: линк „Откажи часа“", bool(cancel_link) and "/cancel/" in cancel_link, str(cancel_link))
        # 3. Calendar file
        r = await ctx.request.get(BASE + href)
        txt = await r.text()
        check("Календарен файл: text/calendar с 2 напомняния", r.ok and "BEGIN:VCALENDAR" in txt and txt.count("BEGIN:VALARM") == 2, str(r.status))
        check("Календарен файл: съдържа линк за отказ", "/cancel/" in txt.replace("\r\n ", ""))
        r = await ctx.request.get(BASE + "/api/public/calendar?shop=x&service=y&start=nope")
        check("Календарен файл: отказва грешни данни (400)", r.status == 400, str(r.status))

        # Cancel page
        await pg.goto(BASE + cancel_link, wait_until="networkidle")
        await pg.fill("input[type=tel]", "123"); await pg.click("button:has-text('Откажи часа')"); await pg.wait_for_timeout(300)
        check("Отказ: грешен телефон показва грешка", await pg.locator("text=валиден български номер").count() == 1)
        # 4. Instagram: remind page
        ig = await b.new_context(viewport={"width": 390, "height": 844}, user_agent=IG)
        ipg = await page(ig, errs)
        await ipg.goto(BASE + "/remind?" + href.split("?", 1)[1], wait_until="networkidle")
        check("Instagram: страница с 3 стъпки за Safari", await ipg.locator("text=Отвори във").count() >= 1)
        await ig.close()

        # 5. Specialist profile
        await pg.goto(BASE + "/book/demo-center", wait_until="networkidle")
        await pg.click("text=Профил и работа →"); await pg.wait_for_url(re.compile(r"/pro/")); await pg.wait_for_selector("a:has-text('Запиши час при')", timeout=10000)
        check("Профил на специалист: бутон „Запиши час при …“", await pg.locator("a:has-text('Запиши час при')").count() == 1)
        await pg.click("a:has-text('Запиши час при')"); await pg.wait_for_load_state("networkidle"); await pg.wait_for_timeout(500)
        active = await pg.locator("button.choice[data-active=true]").count()
        check("„Запиши при …“ отваря резервацията със специалиста избран", active >= 1, str(active))

        # 6. Review page
        await pg.goto(BASE + "/review/146862d5-6af1-49a2-bee8-524fd5a02e84?t=146862d5-6af1-49a2-bee8-524fd5a02e84", wait_until="networkidle")
        await pg.click("button:has-text('Публикувай отзива')"); await pg.wait_for_timeout(300)
        check("Отзив: без звезди показва грешка", await pg.locator("text=Избери от 1 до 5 звезди").count() == 1)

        # 7. Registration validation + consent
        await pg.goto(BASE + "/register-shop", wait_until="networkidle")
        await pg.click("button:has-text('Регистрирай салон')"); await pg.wait_for_timeout(500)
        check("Регистрация: празна форма показва грешки", await pg.locator("text=Въведете име на салона").count() >= 1)
        check("Регистрация: има избор на вид салон", await pg.locator("button.chip:has-text('Маникюр')").count() >= 1)
        check("Регистрация: има отметка за общите условия", await pg.locator("input[type=checkbox]").count() >= 1)

        # 8. Login
        await pg.goto(BASE + "/login", wait_until="networkidle")
        check("Вход: Google и имейл", all([await pg.locator(f"text={t}").count() for t in ["Продължи с Google", "Продължи с имейл"]]))
        check("Вход: бутонът за Apple е скрит", await pg.locator("text=Продължи с Apple").count() == 0)
        await pg.fill("input[type=email]", "not-an-email"); await pg.click("button:has-text('Продължи с имейл')"); await pg.wait_for_timeout(300)
        check("Вход: грешен имейл показва грешка", await pg.locator("text=Въведи валиден имейл").count() == 1)
        await pg.goto(BASE + "/me", wait_until="networkidle")
        check("Профил: без вход предлага вход", await pg.locator("text=Продължи с Google").count() == 1)
        await pg.goto(BASE + "/admin", wait_until="networkidle"); await pg.wait_for_timeout(1000)
        check("Панел: без вход пренасочва към вход за салони", "/admin/login" in pg.url, pg.url)

        # 9. Static pages, PWA
        for path, text in [("/privacy", "Политика за поверителност"), ("/terms", "Общи условия"), ("/pricing", "Старт")]:
            await pg.goto(BASE + path, wait_until="networkidle")
            check(f"Страница {path} се зарежда", await pg.locator(f"text={text}").count() >= 1)
            check(f"Страница {path}: без хоризонтално превъртане", await no_overflow(pg))
        for path in ["/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png", "/favicon.ico", "/push-notifications-sw.js"]:
            r = await ctx.request.get(BASE + path); check(f"Файл {path}", r.ok, str(r.status))
        r = await ctx.request.get(BASE + "/sitemap.xml"); t2 = await r.text()
        check("sitemap.xml: валиден и без демо салони", r.ok and "<urlset" in t2 and "/book/demo-" not in t2, str(r.status))
        r = await ctx.request.get(BASE + "/robots.txt"); t3 = await r.text()
        check("robots.txt: сочи към sitemap и крие /admin", r.ok and "Sitemap:" in t3 and "Disallow: /admin" in t3)
        r = await ctx.request.get(BASE + "/api/public/manifest?b=146862d5-6af1-49a2-bee8-524fd5a02e84&t=146862d5-6af1-49a2-bee8-524fd5a02e84")
        check("Манифест за iPhone отваря резервацията", r.ok and "/my-booking/" in (await r.json())["start_url"])
        cdp = await ctx.new_cdp_session(pg); await pg.goto(BASE + "/", wait_until="networkidle")
        inst = await cdp.send("Page.getInstallabilityErrors")
        check("Chrome: сайтът може да се инсталира като приложение", not inst.get("installabilityErrors"), json.dumps(inst)[:200])

        real_errs = [e for e in errs if not re.search(r"favicon|status of 40[04]", e)]
        check("Без грешки в конзолата", not real_errs, " | ".join(real_errs[:3]))
        await b.close()
    ok = sum(1 for r in results if r[1]); print(f"\n{ok}/{len(results)} проверки минаха")
asyncio.run(main())
