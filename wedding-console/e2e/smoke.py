"""Wedding Console 端到端冒烟测试。

前置：后端 8080、前端 5173 均已启动，演示账号 bppppp/bpppppwedding 可用。
运行：pip install playwright，然后 `python e2e/smoke.py`（默认使用本机 Edge，无需下载浏览器）。

流程：登录房东 → 新建组会（同时开通新人账号）→ 右上角切域 → 域配置保存 →
新建账号并授权域 → 租户登录验证域隔离与越权拦截 → 清理测试数据。
"""

import json
import re
import sys
import urllib.error
import urllib.request

from playwright.sync_api import expect, sync_playwright

expect.set_options(timeout=20000)

WEB = "http://127.0.0.1:5173"
API = "http://127.0.0.1:8080"
BROWSER_CHANNEL = "msedge"

DOMAIN_NAME = "E2E 测试组会"
TENANT_USER = "e2e-couple"
TENANT_PASSWORD = "e2e12345"
EXTRA_USER = "e2e-account"
GUEST_NAME = "端到端宾客"
ADMIN_USER = "bppppp"
ADMIN_PASSWORD = "bpppppwedding"

steps: list[str] = []
errors: list[str] = []
failed_responses: list[str] = []


def step(name: str) -> None:
    steps.append(name)
    print(f"[STEP] {name}", flush=True)


# ---------- 接口清理：保证脚本可重复执行 ----------

def api_call(method: str, path: str, token: str | None = None, body=None):
    data = None if body is None else json.dumps(body).encode("utf-8")
    request = urllib.request.Request(API + path, data=data, method=method)
    request.add_header("Content-Type", "application/json; charset=utf-8")
    if token:
        request.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        raise RuntimeError(f"{method} {path} -> {error.code} {error.read().decode('utf-8')}") from error


def cleanup_residue() -> None:
    login = api_call("POST", "/api/auth/login", body={"username": ADMIN_USER, "password": ADMIN_PASSWORD})
    token = login["data"]["token"]
    for account in api_call("GET", "/api/accounts?page=1&size=100", token)["data"]["items"]:
        if account["username"].startswith("e2e-"):
            api_call("DELETE", f"/api/accounts/{account['id']}", token)
    for domain in api_call("GET", "/api/domains", token)["data"]:
        if domain["name"].startswith("E2E"):
            api_call("DELETE", f"/api/domains/{domain['id']}", token)


# ---------- 页面操作 ----------

def login(page, username: str, password: str) -> None:
    page.get_by_placeholder("请输入登录名").fill(username)
    page.get_by_placeholder("请输入密码").fill(password)
    page.get_by_role("button", name="登录", exact=True).click()
    page.locator(".hero h2").wait_for(state="visible", timeout=15000)


def logout(page) -> None:
    page.locator(".user-button").click()
    page.get_by_role("menuitem", name="退出登录").click()
    page.get_by_role("button", name="退出").click()
    page.wait_for_url("**/login", timeout=15000)


def delete_row(page, text: str) -> None:
    row = page.locator(".el-table__row").filter(has_text=text).first
    expect(row).to_be_visible()
    row.get_by_role("button", name="删除", exact=True).click()
    page.locator(".el-message-box").get_by_role("button", name="删除").click()
    page.wait_for_timeout(600)


def run() -> int:
    cleanup_residue()

    with sync_playwright() as p:
        browser = p.chromium.launch(channel=BROWSER_CHANNEL, headless=True)
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        page = context.new_page()
        page.set_default_timeout(15000)

        page.on(
            "console",
            lambda msg: errors.append(f"console.{msg.type}: {msg.text}")
            # 重名用例会故意触发 409，浏览器会把它记成一条网络错误
            if msg.type == "error" and "favicon" not in msg.text and "status of 409" not in msg.text
            else None,
        )
        page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))
        page.on(
            "response",
            lambda response: failed_responses.append(f"{response.status} {response.request.method} {response.url}")
            if response.status >= 400
            else None,
        )

        # 1. 登录房东
        step("房东登录")
        page.goto(WEB)
        page.wait_for_load_state("load")
        expect(page).to_have_url(re.compile(r"/login"))
        login(page, ADMIN_USER, ADMIN_PASSWORD)
        expect(page.locator(".hero h2")).to_contain_text("房东")
        # 默认落在房东域：有管理菜单，没有租户域的宾客名单
        expect(page.locator(".domain-trigger__name")).to_have_text("房东域")
        expect(page.get_by_role("link", name="域管理")).to_be_visible()
        expect(page.get_by_role("link", name="账号管理")).to_be_visible()
        expect(page.get_by_role("link", name="宾客名单")).to_have_count(0)

        # 2. 新建组会并开通新人账号
        step("新建组会并开通新人账号")
        page.get_by_role("link", name="域管理").click()
        page.wait_for_url("**/domains")
        page.get_by_role("button", name="新建组会").click()
        dialog = page.locator(".el-dialog").filter(has_text="新建组会")
        dialog.get_by_placeholder("例如：张伟 & 李娜 的婚礼").fill(DOMAIN_NAME)
        dialog.get_by_placeholder("新郎姓名").fill("测试新郎")
        dialog.get_by_placeholder("新娘姓名").fill("测试新娘")
        dialog.get_by_placeholder("例如：杭州 · 云栖竹径").fill("上海 · 外滩")
        dialog.get_by_placeholder("例如：zhangwei-lina").fill(TENANT_USER)
        dialog.get_by_placeholder("至少 6 位").fill(TENANT_PASSWORD)
        dialog.get_by_role("button", name="创建并开启域").click()
        expect(page.locator(".el-message--success").last).to_contain_text("已开启")
        expect(page.get_by_role("cell", name=re.compile(DOMAIN_NAME))).to_be_visible()

        # 3. 右上角切域：切到租户域后只剩租户能力
        step("右上角切换到新域")
        page.locator(".domain-trigger").click()
        page.locator(".domain-menu .el-dropdown-menu__item").filter(has_text=DOMAIN_NAME).click()
        expect(page.locator(".domain-trigger__name")).to_have_text(DOMAIN_NAME)
        expect(page.get_by_role("link", name="域管理")).to_have_count(0)
        expect(page.get_by_role("link", name="账号管理")).to_have_count(0)
        expect(page.get_by_role("link", name="宾客名单")).to_be_visible()

        # 4. 域配置
        step("进入域配置并保存")
        page.get_by_role("link", name="域配置").click()
        page.wait_for_url("**/domain/settings")
        expect(page.get_by_placeholder("例如：张伟 & 李娜 的婚礼")).to_have_value(DOMAIN_NAME)
        page.get_by_placeholder("婚礼主题、流程备注等").fill("端到端测试备注")
        page.get_by_role("button", name="保存配置").click()
        expect(page.locator(".el-message--success").last).to_contain_text("已保存")

        # 5. 宾客白名单：新增、重名拦截、编辑、移除
        step("维护宾客白名单")
        page.get_by_role("link", name="宾客名单").click()
        page.wait_for_url("**/domain/guests")
        page.get_by_role("button", name="新增宾客").click()
        dialog = page.locator(".el-dialog").filter(has_text="新增宾客")
        dialog.get_by_placeholder("例如：王小明").fill(GUEST_NAME)
        dialog.get_by_placeholder("选填，用于联系").fill("13800000000")
        dialog.get_by_placeholder("选填，例如：大学同学").fill("端到端测试")
        dialog.get_by_role("button", name="确定").click()
        expect(page.get_by_role("cell", name=re.compile(GUEST_NAME))).to_be_visible()

        # 姓名是 key：重复添加被拒绝
        page.get_by_role("button", name="新增宾客").click()
        dialog = page.locator(".el-dialog").filter(has_text="新增宾客")
        dialog.get_by_placeholder("例如：王小明").fill(GUEST_NAME)
        dialog.get_by_role("button", name="确定").click()
        expect(page.locator(".el-message--error").last).to_contain_text("不能重复")
        dialog.get_by_role("button", name="取消").click()

        # 编辑改名
        row = page.locator(".el-table__row").filter(has_text=GUEST_NAME).first
        row.get_by_role("button", name="编辑").click()
        dialog = page.locator(".el-dialog").filter(has_text="编辑宾客")
        dialog.get_by_placeholder("例如：王小明").fill(GUEST_NAME + "-改")
        dialog.get_by_role("button", name="确定").click()
        expect(page.get_by_role("cell", name=re.compile(GUEST_NAME + "-改"))).to_be_visible()

        # 移除后名单为空
        row = page.locator(".el-table__row").filter(has_text=GUEST_NAME + "-改").first
        row.get_by_role("button", name="移除").click()
        page.locator(".el-message-box").get_by_role("button", name="移除").click()
        page.wait_for_timeout(600)
        expect(page.get_by_role("cell", name=re.compile(GUEST_NAME + "-改"))).to_have_count(0)

        # 6. 切回房东域，恢复管理能力后再建账号
        step("切回房东域")
        page.locator(".domain-trigger").click()
        page.locator(".domain-menu .el-dropdown-menu__item").filter(has_text="房东域").click()
        expect(page.locator(".domain-trigger__name")).to_have_text("房东域")
        expect(page.get_by_role("link", name="域管理")).to_be_visible()
        expect(page.get_by_role("link", name="账号管理")).to_be_visible()

        # 7. 新建账号并授权已有域
        step("新建账号并选择有效域")
        page.get_by_role("link", name="账号管理").click()
        page.wait_for_url("**/accounts")
        page.get_by_role("button", name="新建账号").click()
        dialog = page.locator(".el-dialog").filter(has_text="新建账号")
        dialog.get_by_placeholder("3-64 位字母、数字或 _ . @ -").fill(EXTRA_USER)
        dialog.get_by_placeholder("至少 6 位").fill("e2e12345")
        dialog.get_by_placeholder("留空则与登录名一致").fill("E2E 授权账号")
        dialog.locator(".el-select__wrapper").first.click()
        # 不依赖具体域名：点当前展开下拉里的第一个可见域
        page.locator(".el-select-dropdown:visible .el-select-dropdown__item").first.click()
        page.keyboard.press("Escape")
        dialog.get_by_role("button", name="创建账号").click()
        expect(page.locator(".el-message--success").last).to_contain_text("账号已创建")
        expect(page.get_by_role("cell", name=re.compile(EXTRA_USER))).to_be_visible()

        # 6. 租户登录：只能看到自己的域，越权被拦
        step("租户登录并验证域隔离")
        logout(page)
        login(page, TENANT_USER, TENANT_PASSWORD)
        expect(page.locator(".domain-trigger__name")).to_have_text(DOMAIN_NAME)
        page.locator(".domain-trigger").click()
        expect(page.locator(".domain-menu .el-dropdown-menu__item")).to_have_count(1)
        page.keyboard.press("Escape")
        expect(page.get_by_role("link", name="账号管理")).to_have_count(0)
        expect(page.get_by_role("link", name="域管理")).to_have_count(0)

        page.goto(f"{WEB}/accounts")
        page.wait_for_url("**/dashboard")
        expect(page.locator(".el-message").last).to_contain_text("仅房东")

        # 7. 清理测试数据
        step("清理测试数据")
        logout(page)
        login(page, ADMIN_USER, ADMIN_PASSWORD)
        page.get_by_role("link", name="账号管理").click()
        page.wait_for_url("**/accounts")
        delete_row(page, EXTRA_USER)
        delete_row(page, TENANT_USER)
        page.get_by_role("link", name="域管理").click()
        page.wait_for_url("**/domains")
        delete_row(page, DOMAIN_NAME)
        expect(page.get_by_role("cell", name=re.compile(DOMAIN_NAME))).to_have_count(0)

        browser.close()

    print("\n=== 步骤 ===")
    for index, name in enumerate(steps, start=1):
        print(f"{index}. {name}")

    if errors:
        print("\n=== 控制台错误 ===")
        for item in errors:
            print(item)
        print("\n=== 失败请求 ===")
        for item in failed_responses:
            print(item)
        return 1

    print("\n全部通过，无控制台错误。")
    return 0


if __name__ == "__main__":
    sys.exit(run())
