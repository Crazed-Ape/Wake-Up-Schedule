#pragma once

#include <QObject>
#include <QString>
#include <QtQml/qqml.h>

// Stands in for Kirigami's FormData on Windows, where Kirigami isn't shipped, so the six settings pages
// shared with Plasma (package/contents/ui/config) load unchanged. Only what those pages use is here:
// a row's label and whether it starts a section. stand-ins/FormLayout.qml reads it to lay the rows out.
class FormDataAttached : public QObject
{
    Q_OBJECT
    Q_PROPERTY(QString label READ label WRITE setLabel NOTIFY labelChanged)
    Q_PROPERTY(bool isSection READ isSection WRITE setIsSection NOTIFY isSectionChanged)
    Q_PROPERTY(bool checkable READ checkable WRITE setCheckable NOTIFY checkableChanged)
public:
    explicit FormDataAttached(QObject *parent) : QObject(parent) {}
    QString label() const { return m_label; }
    void setLabel(const QString &v) { if (v != m_label) { m_label = v; emit labelChanged(); } }
    bool isSection() const { return m_isSection; }
    void setIsSection(bool v) { if (v != m_isSection) { m_isSection = v; emit isSectionChanged(); } }
    bool checkable() const { return m_checkable; }
    void setCheckable(bool v) { if (v != m_checkable) { m_checkable = v; emit checkableChanged(); } }
signals:
    void labelChanged();
    void isSectionChanged();
    void checkableChanged();
private:
    QString m_label;
    bool m_isSection = false;
    bool m_checkable = false;
};

class FormData : public QObject
{
    Q_OBJECT
    QML_ATTACHED(FormDataAttached)
public:
    static FormDataAttached *qmlAttachedProperties(QObject *object) { return new FormDataAttached(object); }
};
