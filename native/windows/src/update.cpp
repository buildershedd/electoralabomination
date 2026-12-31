#include "update.h"
#include <commctrl.h>
#include <shellapi.h>
#include <atomic>
#include <functional>
#include <thread>
#include "util.h"

namespace update {
namespace {

// run `node.exe update.js <args>`, giving each piece of its output as it comes; true when it ended well
bool node(const std::wstring &folder, const std::wstring &args, const std::function<void(const std::string &)> &read) {
  SECURITY_ATTRIBUTES inherit = { sizeof inherit, nullptr, TRUE };
  HANDLE from, to;
  if (!CreatePipe(&from, &to, &inherit, 0)) return false;
  SetHandleInformation(from, HANDLE_FLAG_INHERIT, 0);
  std::wstring line = L"\"" + folder + L"\\node.exe\" \"" + folder + L"\\update.js\" " + args;
  STARTUPINFOW si = {};
  si.cb = sizeof si;
  si.dwFlags = STARTF_USESTDHANDLES;
  si.hStdOutput = to;
  PROCESS_INFORMATION pi = {};
  const BOOL ran = CreateProcessW(nullptr, &line[0], nullptr, nullptr, TRUE, CREATE_NO_WINDOW, nullptr, nullptr, &si, &pi);
  CloseHandle(to);
  if (!ran) {
    CloseHandle(from);
    return false;
  }
  char buffer[8192];
  DWORD n = 0;
  while (ReadFile(from, buffer, sizeof buffer, &n, nullptr) && n) read(std::string(buffer, n));
  CloseHandle(from);
  WaitForSingleObject(pi.hProcess, INFINITE);
  DWORD code = 1;
  GetExitCodeProcess(pi.hProcess, &code);
  CloseHandle(pi.hThread);
  CloseHandle(pi.hProcess);
  return code == 0;
}

bool writable(const std::wstring &folder) {
  const std::wstring probe = folder + L"\\.update";
  HANDLE f = CreateFileW(probe.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, FILE_ATTRIBUTE_TEMPORARY | FILE_FLAG_DELETE_ON_CLOSE, nullptr);
  if (f == INVALID_HANDLE_VALUE) return false;
  CloseHandle(f);
  return true;
}

// once this process has gone, copy the unpacked app over this one and start it
bool swap(const std::wstring &fresh, const std::wstring &folder, const std::wstring &temp) {
  const std::wstring script = temp + L"\\swap.cmd";
  // the folders go in by environment, so no name in them is read as part of the script
  static const char text[] =
      "@echo off\r\n"
      ":wait\r\n"
      "tasklist /FI \"PID eq %EA_PID%\" | find \"%EA_PID%\" >nul && (ping -n 2 127.0.0.1 >nul & goto wait)\r\n"
      "robocopy \"%EA_NEW%\" \"%EA_DIR%\" /E /R:30 /W:1 /NFL /NDL /NJH /NJS /NP >nul\r\n"
      "rmdir /s /q \"%EA_NEW%\"\r\n"
      "start \"\" \"%EA_DIR%\\elabs.exe\"\r\n";
  HANDLE f = CreateFileW(script.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
  if (f == INVALID_HANDLE_VALUE) return false;
  DWORD n = 0;
  const BOOL wrote = WriteFile(f, text, sizeof text - 1, &n, nullptr);
  CloseHandle(f);
  if (!wrote) return false;
  SetEnvironmentVariableW(L"EA_PID", std::to_wstring(GetCurrentProcessId()).c_str());
  SetEnvironmentVariableW(L"EA_NEW", fresh.c_str());
  SetEnvironmentVariableW(L"EA_DIR", folder.c_str());
  std::wstring line = L"cmd.exe /d /s /c \"\"" + script + L"\"\"";
  STARTUPINFOW si = {};
  si.cb = sizeof si;
  PROCESS_INFORMATION pi = {};
  if (!CreateProcessW(nullptr, &line[0], nullptr, nullptr, FALSE, CREATE_NO_WINDOW, nullptr, temp.c_str(), &si, &pi)) return false;
  CloseHandle(pi.hThread);
  CloseHandle(pi.hProcess);
  return true;
}

struct Offer {
  HWND window;
  std::wstring folder, temp, url, page, title, body, app, go, later, downloading, installing, failed, open;
  std::atomic<int> percent{ 0 }, state{ 0 }; // 0 asking, 1 downloading, 2 ready to swap, 3 failed
  bool told = false;
  std::wstring shown;
};

std::wstring at(const std::wstring &text, int percent) {
  std::wstring s = text;
  const size_t i = s.find(L"{pct}");
  if (i != std::wstring::npos) s.replace(i, 5, std::to_wstring(percent) + L"%");
  return s;
}

HRESULT CALLBACK dialog(HWND d, UINT message, WPARAM w, LPARAM, LONG_PTR data) {
  Offer &o = *(Offer *)data;
  if (message == TDN_BUTTON_CLICKED && w == 100) {
    if (o.state == 3) { // the button now opens the release page
      ShellExecuteW(nullptr, L"open", o.page.c_str(), nullptr, nullptr, SW_SHOWNORMAL);
      return S_OK;
    }
    o.state = 1;
    SendMessageW(d, TDM_ENABLE_BUTTON, 100, FALSE);
    SendMessageW(d, TDM_ENABLE_BUTTON, 101, FALSE);
    std::thread([&o] {
      std::string tail;
      const bool ok = node(o.folder, L"get \"" + o.url + L"\" \"" + o.temp + L"\"", [&](const std::string &s) {
        tail += s;
        for (size_t end; (end = tail.find('\n')) != std::string::npos; tail.erase(0, end + 1)) {
          const int n = atoi(tail.substr(0, end).c_str());
          if (n) o.percent = n;
        }
      });
      o.state = ok ? 2 : 3;
    }).detach();
    return S_FALSE; // stays up, showing how far it has got
  }
  if (message == TDN_BUTTON_CLICKED && o.state == 1) return S_FALSE; // not while it downloads
  if (message == TDN_TIMER && o.state) {
    if (o.state == 1) {
      SendMessageW(d, TDM_SET_PROGRESS_BAR_POS, o.percent, 0);
      std::wstring now = at(o.downloading, o.percent);
      if (now != o.shown) SendMessageW(d, TDM_SET_ELEMENT_TEXT, TDE_CONTENT, (LPARAM)(o.shown = now).c_str());
    } else if (o.state == 2 && !o.told) {
      o.told = true;
      SendMessageW(d, TDM_SET_PROGRESS_BAR_POS, 100, 0);
      SendMessageW(d, TDM_SET_ELEMENT_TEXT, TDE_CONTENT, (LPARAM)o.installing.c_str());
      if (swap(o.temp + L"\\new\\elabs", o.folder, o.temp)) PostMessageW(o.window, WM_CLOSE, 0, 0);
      else o.state = 3, o.told = false;
    } else if (o.state == 3 && !o.told) {
      o.told = true;
      SendMessageW(d, TDM_SET_ELEMENT_TEXT, TDE_CONTENT, (LPARAM)(o.failed + L"\n\n" + o.page).c_str());
      SendMessageW(d, TDM_ENABLE_BUTTON, 100, TRUE);
      SendMessageW(d, TDM_ENABLE_BUTTON, 101, TRUE);
    }
  }
  return S_OK;
}

} // namespace

void look(HWND window, UINT message, const std::wstring &folder) {
  if (!writable(folder)) return; // a copy that can't replace itself doesn't ask
  std::thread([window, message, folder] {
    Sleep(2000);
    std::string json;
    if (node(folder, L"latest", [&](const std::string &s) { json += s; })) {
      std::string *answer = new std::string(json);
      if (!PostMessageW(window, message, 0, (LPARAM)answer)) delete answer;
    }
  }).detach();
}

void offer(HWND window, Engine &ea, const std::wstring &folder, LPARAM answer) {
  std::string *release = (std::string *)answer;
  const json j = ea.get("update", { *release, "win-native" });
  delete release;
  if (!j.is_object()) return;
  wchar_t temp[MAX_PATH];
  GetTempPathW(MAX_PATH, temp);
  static Offer o; // the download's thread may outlive the dialog's frame
  auto s = [&](const char *k) { return j.contains(k) && j[k].is_string() ? wide(j[k].get<std::string>()) : std::wstring(); };
  o.window = window, o.folder = folder;
  o.temp = std::wstring(temp) + L"elabs-update-" + std::to_wstring(GetCurrentProcessId());
  CreateDirectoryW(o.temp.c_str(), nullptr);
  o.url = s("url"), o.page = s("page"), o.title = s("title"), o.body = s("body"), o.app = s("app");
  o.go = s("go"), o.later = s("later"), o.downloading = s("downloading"), o.installing = s("installing"), o.failed = s("failed");
  if (o.url.find(L'"') != std::wstring::npos) return;
  const TASKDIALOG_BUTTON buttons[] = { { 100, o.go.c_str() }, { 101, o.later.c_str() } };
  TASKDIALOGCONFIG c = {};
  c.cbSize = sizeof c;
  c.hwndParent = window;
  c.dwFlags = TDF_SHOW_PROGRESS_BAR | TDF_CALLBACK_TIMER | TDF_ALLOW_DIALOG_CANCELLATION | (j.value("rtl", false) ? TDF_RTL_LAYOUT : 0);
  c.pszWindowTitle = o.app.c_str();
  c.pszMainIcon = TD_INFORMATION_ICON;
  c.pszMainInstruction = o.title.c_str();
  c.pszContent = o.body.c_str();
  c.pButtons = buttons;
  c.cButtons = 2;
  c.nDefaultButton = 100;
  c.pfCallback = dialog;
  c.lpCallbackData = (LONG_PTR)&o;
  TaskDialogIndirect(&c, nullptr, nullptr, nullptr);
}

} // namespace update
