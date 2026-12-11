#pragma once

#include <QHash>
#include <QQmlPropertyMap>
#include <QSettings>
#include <QStringList>

// The saved settings, shaped like Plasma's Plasmoid.configuration so the shared QML reads and writes them
// the same way (cfg.use24h, cfg.schedules = ..., onSchedulesChanged). Every key, its type and its default
// come from the same kcfg files Plasma reads (package/contents/config/main.xml, plus the Windows-only
// windows.xml), so the two versions can't drift. Values are kept in an INI file with QSettings.
class Settings : public QQmlPropertyMap
{
    Q_OBJECT
public:
    // schemaFiles: kcfg XML files, read in order. storePath: the INI file (created when first written).
    Settings(const QStringList &schemaFiles, const QString &storePath, QObject *parent = nullptr);

    Q_INVOKABLE QVariant defaultValue(const QString &key) const;
    Q_INVOKABLE bool isKnown(const QString &key) const { return m_types.contains(key); }
    Q_INVOKABLE void sync() { m_store.sync(); }
    QString storePath() const { return m_store.fileName(); }
    int count() const { return m_types.size(); }
    // Problems met while reading the schema files (empty when all is well), for the self-test.
    QStringList problems() const { return m_problems; }

protected:
    QVariant updateValue(const QString &key, const QVariant &input) override;

private:
    void readSchema(const QString &path);
    QVariant coerce(const QString &key, const QVariant &value) const;

    QSettings m_store;
    QHash<QString, QString> m_types;      // key -> "Int", "Bool" or "String"
    QHash<QString, QVariant> m_defaults;
    QStringList m_problems;
};
