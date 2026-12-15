#include "imethod.h"

#include <QGuiApplication>
#include <QtWaylandClient/QWaylandClientExtensionTemplate>
#include <QtWaylandClient/private/qwaylanddisplay_p.h>
#include <QtWaylandClient/private/qwaylandinputdevice_p.h>
#include <QtWaylandClient/private/qwaylandintegration_p.h>
#include <QtWaylandClient/private/qwaylandshellintegration_p.h>
#include <QtWaylandClient/private/qwaylandshellsurface_p.h>
#include <QtWaylandClient/private/qwaylandwindow_p.h>

#include <wayland-client-protocol.h>
#include <xkbcommon/xkbcommon.h>

#include <algorithm>
#include <cstring>

#include <sys/mman.h>
#include <unistd.h>

#include "qwayland-input-method-unstable-v2.h"

namespace stack {

namespace {

class Manager : public QWaylandClientExtensionTemplate<Manager>, public QtWayland::zwp_input_method_manager_v2
{
public:
    Manager()
        : QWaylandClientExtensionTemplate<Manager>(1)
    {
        initialize();
    }
};

Manager *manager()
{
    static Manager *m = new Manager();
    return m;
}

bool ownFocus()
{
    auto *integration = QtWaylandClient::QWaylandIntegration::instance();
    auto *display = integration ? integration->display() : nullptr;
    auto *device = display ? display->defaultInputDevice() : nullptr;
    return device && device->keyboardFocus();
}

wl_seat *seat()
{
    auto *app = qGuiApp ? qGuiApp->nativeInterface<QNativeInterface::QWaylandApplication>() : nullptr;
    return app ? app->seat() : nullptr;
}

class PopupSurface : public QtWaylandClient::QWaylandShellSurface
{
public:
    PopupSurface(QtWaylandClient::QWaylandWindow *window, ::zwp_input_popup_surface_v2 *popup)
        : QWaylandShellSurface(window)
        , m_popup(popup)
    {
    }

    ~PopupSurface() override
    {
        if (m_popup)
            zwp_input_popup_surface_v2_destroy(m_popup);
    }

private:
    ::zwp_input_popup_surface_v2 *m_popup;
};

class PopupIntegration : public QtWaylandClient::QWaylandShellIntegration
{
public:
    bool initialize(QtWaylandClient::QWaylandDisplay *) override { return true; }

    QtWaylandClient::QWaylandShellSurface *createShellSurface(QtWaylandClient::QWaylandWindow *window) override
    {
        return new PopupSurface(window, InputMethod::instance()->popupFor(window->wlSurface()));
    }
};

PopupIntegration *popupIntegration()
{
    static PopupIntegration *p = new PopupIntegration();
    return p;
}

}

class InputMethodObject : public QtWayland::zwp_input_method_v2
{
public:
    explicit InputMethodObject(InputMethod *owner)
        : m_owner(owner)
    {
    }

    ~InputMethodObject() override
    {
        if (isInitialized())
            destroy();
    }

protected:
    void zwp_input_method_v2_activate() override
    {
        m_pending = true;
        m_fresh = true;
    }
    void zwp_input_method_v2_deactivate() override { m_pending = false; }
    void zwp_input_method_v2_done() override
    {
        if (m_fresh)
            m_ours = ownFocus();
        m_fresh = false;
        m_owner->applyDone(m_pending && !m_ours);
    }
    void zwp_input_method_v2_unavailable() override { m_owner->lost(); }

private:
    InputMethod *m_owner;
    bool m_pending = false;
    bool m_fresh = false;
    bool m_ours = false;
};

class KeyboardGrab : public QtWayland::zwp_input_method_keyboard_grab_v2
{
public:
    explicit KeyboardGrab(InputMethod *owner)
        : m_owner(owner)
    {
    }

    ~KeyboardGrab() override
    {
        if (isInitialized())
            release();
    }

protected:
    void zwp_input_method_keyboard_grab_v2_keymap(uint32_t format, int32_t fd, uint32_t size) override
    {
        if (m_owner->m_grab == this)
            m_owner->keymap(format, fd, size);
        else
            close(fd);
    }
    void zwp_input_method_keyboard_grab_v2_key(uint32_t, uint32_t, uint32_t key, uint32_t state) override
    {
        if (m_owner->m_grab == this)
            m_owner->keyEvent(key, state);
    }
    void zwp_input_method_keyboard_grab_v2_modifiers(uint32_t, uint32_t depressed, uint32_t latched, uint32_t locked, uint32_t group) override
    {
        if (m_owner->m_grab == this)
            m_owner->mods(depressed, latched, locked, group);
    }
    void zwp_input_method_keyboard_grab_v2_repeat_info(int32_t rate, int32_t delay) override
    {
        if (m_owner->m_grab == this)
            m_owner->repeatInfo(rate, delay);
    }

private:
    InputMethod *m_owner;
};

InputMethod::InputMethod()
{
    m_repeat.setSingleShot(false);
    connect(&m_repeat, &QTimer::timeout, this, [this] {
        m_repeat.setInterval(std::max(1, 1000 / std::max(1, m_repeatRate)));
        emitKey(m_repeatCode);
    });
    connect(manager(), &QWaylandClientExtension::activeChanged, this, [this] {
        if (m_enabled && manager()->isActive())
            bind();
        else
            unbind();
        emit availableChanged();
    });
}

InputMethod::~InputMethod()
{
    unbind();
    if (m_xkb)
        xkb_context_unref(m_xkb);
}

InputMethod *InputMethod::instance()
{
    static InputMethod *self = new InputMethod();
    return self;
}

InputMethod *InputMethod::create(QQmlEngine *, QJSEngine *)
{
    InputMethod *self = instance();
    QJSEngine::setObjectOwnership(self, QJSEngine::CppOwnership);
    return self;
}

bool InputMethod::available() const
{
    return manager()->isActive() && !m_unavailable;
}

void InputMethod::setEnabled(bool enabled)
{
    if (enabled == m_enabled)
        return;
    m_enabled = enabled;
    if (m_enabled)
        bind();
    else
        unbind();
    emit enabledChanged();
}

void InputMethod::bind()
{
    if (m_im || m_unavailable || !manager()->isActive())
        return;
    wl_seat *s = seat();
    if (!s)
        return;
    m_im = new InputMethodObject(this);
    m_im->init(manager()->get_input_method(s));
    m_serial = 0;
}

void InputMethod::unbind()
{
    setGrabbing(false);
    delete m_im;
    m_im = nullptr;
    if (m_active) {
        m_active = false;
        emit activeChanged();
    }
}

void InputMethod::applyDone(bool active)
{
    ++m_serial;
    if (!active)
        setGrabbing(false);
    if (active == m_active)
        return;
    m_active = active;
    emit activeChanged();
}

void InputMethod::lost()
{
    m_unavailable = true;
    unbind();
    emit availableChanged();
}

::zwp_input_popup_surface_v2 *InputMethod::popupFor(::wl_surface *surface)
{
    return m_im && surface ? m_im->get_input_popup_surface(surface) : nullptr;
}

bool InputMethod::commit(const QString &text)
{
    const QByteArray utf8 = text.toUtf8();
    if (!m_im || !m_active || utf8.isEmpty() || utf8.size() > MaxCommitBytes)
        return false;
    m_im->commit_string(text);
    m_im->commit(m_serial);
    return true;
}

void InputMethod::setGrabbing(bool grab)
{
    if (grab == grabbing())
        return;
    if (grab) {
        if (!m_im || !m_active)
            return;
        m_grab = new KeyboardGrab(this);
        m_grab->init(m_im->grab_keyboard());
    } else {
        m_repeat.stop();
        KeyboardGrab *old = m_grab;
        m_grab = nullptr;
        QTimer::singleShot(0, this, [old] { delete old; });
        dropKeymap();
    }
    emit grabbingChanged();
}

void InputMethod::dropKeymap()
{
    if (m_state)
        xkb_state_unref(m_state);
    if (m_keymap)
        xkb_keymap_unref(m_keymap);
    m_state = nullptr;
    m_keymap = nullptr;
}

void InputMethod::keymap(uint32_t format, int fd, uint32_t size)
{
    if (format != WL_KEYBOARD_KEYMAP_FORMAT_XKB_V1 || size == 0 || size > MaxKeymap) {
        close(fd);
        return;
    }
    void *data = mmap(nullptr, size, PROT_READ, MAP_PRIVATE, fd, 0);
    close(fd);
    if (data == MAP_FAILED)
        return;
    if (!m_xkb)
        m_xkb = xkb_context_new(XKB_CONTEXT_NO_FLAGS);
    xkb_keymap *map = m_xkb ? xkb_keymap_new_from_buffer(m_xkb, static_cast<const char *>(data), strnlen(static_cast<const char *>(data), size), XKB_KEYMAP_FORMAT_TEXT_V1, XKB_KEYMAP_COMPILE_NO_FLAGS) : nullptr;
    munmap(data, size);
    if (!map)
        return;
    dropKeymap();
    m_keymap = map;
    m_state = xkb_state_new(map);
}

void InputMethod::mods(uint32_t depressed, uint32_t latched, uint32_t locked, uint32_t group)
{
    if (m_state)
        xkb_state_update_mask(m_state, depressed, latched, locked, 0, 0, group);
}

void InputMethod::repeatInfo(int32_t rate, int32_t delay)
{
    m_repeatRate = std::clamp(rate, 0, 1000);
    m_repeatDelay = std::clamp(delay, 0, 10000);
}

void InputMethod::keyEvent(uint32_t key, uint32_t state)
{
    if (!m_state || key > 0xffff)
        return;
    const uint32_t code = key + 8;
    if (state != WL_KEYBOARD_KEY_STATE_PRESSED) {
        if (code == m_repeatCode)
            m_repeat.stop();
        return;
    }
    emitKey(code);
    if (!m_keymap)
        return;
    if (m_repeatRate > 0 && xkb_keymap_key_repeats(m_keymap, code)) {
        m_repeatCode = code;
        m_repeat.start(m_repeatDelay);
    } else {
        m_repeat.stop();
    }
}

void InputMethod::emitKey(uint32_t code)
{
    if (!m_state || !m_grab)
        return;
    const xkb_keysym_t sym = xkb_state_key_get_one_sym(m_state, code);
    if (sym == XKB_KEY_NoSymbol)
        return;
    char name[64];
    if (xkb_keysym_get_name(sym, name, sizeof name) <= 0)
        return;
    QString text;
    const bool command = xkb_state_mod_name_is_active(m_state, XKB_MOD_NAME_CTRL, XKB_STATE_MODS_EFFECTIVE) > 0
        || xkb_state_mod_name_is_active(m_state, XKB_MOD_NAME_ALT, XKB_STATE_MODS_EFFECTIVE) > 0
        || xkb_state_mod_name_is_active(m_state, XKB_MOD_NAME_LOGO, XKB_STATE_MODS_EFFECTIVE) > 0;
    if (!command) {
        char buf[16];
        const int n = xkb_state_key_get_utf8(m_state, code, buf, sizeof buf);
        if (n > 0 && n < static_cast<int>(sizeof buf) && static_cast<unsigned char>(buf[0]) >= 0x20 && buf[0] != 0x7f)
            text = QString::fromUtf8(buf, n);
    }
    emit key(QString::fromLatin1(name), text);
}

InputPopupWindow::InputPopupWindow(QObject *parent)
    : WindowBase(parent)
{
    m_visible = false;
}

void InputPopupWindow::prepare()
{
    if (auto *w = dynamic_cast<QtWaylandClient::QWaylandWindow *>(m_window->handle()))
        w->setShellIntegration(popupIntegration());
}

}
