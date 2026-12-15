#pragma once

#include <QObject>
#include <QQmlEngine>
#include <QTimer>

#include "window.h"

struct xkb_context;
struct xkb_keymap;
struct xkb_state;
struct wl_surface;
struct zwp_input_popup_surface_v2;

namespace stack {

class InputMethodObject;
class KeyboardGrab;

class InputMethod : public QObject
{
    Q_OBJECT
    QML_ELEMENT
    QML_SINGLETON
    Q_PROPERTY(bool enabled READ enabled WRITE setEnabled NOTIFY enabledChanged)
    Q_PROPERTY(bool available READ available NOTIFY availableChanged)
    Q_PROPERTY(bool active READ active NOTIFY activeChanged)
    Q_PROPERTY(bool grabbing READ grabbing WRITE setGrabbing NOTIFY grabbingChanged)

public:
    ~InputMethod() override;

    static InputMethod *instance();
    static InputMethod *create(QQmlEngine *, QJSEngine *);

    bool enabled() const { return m_enabled; }
    void setEnabled(bool enabled);
    bool available() const;
    bool active() const { return m_active; }
    bool grabbing() const { return m_grab != nullptr; }
    void setGrabbing(bool grab);

    Q_INVOKABLE bool commit(const QString &text);

    ::zwp_input_popup_surface_v2 *popupFor(::wl_surface *surface);

    static constexpr int MaxCommitBytes = 4000;
    static constexpr int MaxKeymap = 1 << 20;

signals:
    void enabledChanged();
    void availableChanged();
    void activeChanged();
    void grabbingChanged();
    void key(const QString &name, const QString &text);

private:
    InputMethod();

    friend class InputMethodObject;
    friend class KeyboardGrab;

    void bind();
    void unbind();
    void applyDone(bool active);
    void lost();
    void keymap(uint32_t format, int fd, uint32_t size);
    void keyEvent(uint32_t key, uint32_t state);
    void mods(uint32_t depressed, uint32_t latched, uint32_t locked, uint32_t group);
    void repeatInfo(int32_t rate, int32_t delay);
    void emitKey(uint32_t code);
    void dropKeymap();

    bool m_enabled = false;
    bool m_active = false;
    bool m_unavailable = false;
    uint32_t m_serial = 0;
    InputMethodObject *m_im = nullptr;
    KeyboardGrab *m_grab = nullptr;
    xkb_context *m_xkb = nullptr;
    xkb_keymap *m_keymap = nullptr;
    xkb_state *m_state = nullptr;
    uint32_t m_repeatCode = 0;
    int m_repeatRate = 25;
    int m_repeatDelay = 600;
    QTimer m_repeat;
};

class InputPopupWindow : public WindowBase
{
    Q_OBJECT
    QML_ELEMENT

public:
    explicit InputPopupWindow(QObject *parent = nullptr);

protected:
    void prepare() override;
    bool releaseOnHide() const override { return true; }
};

}
