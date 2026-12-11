#include "Settings.h"

#include <QFile>
#include <QXmlStreamReader>

Settings::Settings(const QStringList &schemaFiles, const QString &storePath, QObject *parent)
    : QQmlPropertyMap(this, parent)
    , m_store(storePath, QSettings::IniFormat)
{
    for (const QString &path : schemaFiles)
        readSchema(path);
    // The saved value where there is one, the default otherwise. Keys the schema doesn't know are ignored,
    // so a settings file from a newer version can't add anything unexpected.
    for (auto it = m_types.constBegin(); it != m_types.constEnd(); ++it) {
        const QString &key = it.key();
        insert(key, m_store.contains(key) ? coerce(key, m_store.value(key)) : m_defaults.value(key));
    }
}

QVariant Settings::defaultValue(const QString &key) const
{
    return m_defaults.value(key);
}

// QML wrote a value: keep it in its declared type, and save it.
QVariant Settings::updateValue(const QString &key, const QVariant &input)
{
    if (!m_types.contains(key))
        return input;
    const QVariant value = coerce(key, input);
    m_store.setValue(key, value);
    return value;
}

QVariant Settings::coerce(const QString &key, const QVariant &value) const
{
    const QString type = m_types.value(key);
    if (type == QLatin1String("Bool")) {
        // QSettings reads booleans back from an INI file as the strings "true" and "false".
        if (value.typeId() == QMetaType::QString)
            return value.toString().trimmed().compare(QLatin1String("true"), Qt::CaseInsensitive) == 0;
        return value.toBool();
    }
    if (type == QLatin1String("Int")) {
        bool ok = false;
        const double number = value.toDouble(&ok);
        return ok ? qRound(number) : m_defaults.value(key).toInt();
    }
    if (type == QLatin1String("Double"))
        return value.toDouble();
    return value.toString();
}

void Settings::readSchema(const QString &path)
{
    QFile file(path);
    if (!file.open(QIODevice::ReadOnly)) {
        m_problems << QStringLiteral("can't read %1").arg(path);
        return;
    }
    QXmlStreamReader xml(&file);
    QString name, type;
    while (!xml.atEnd()) {
        xml.readNext();
        if (xml.isStartElement() && xml.name() == QLatin1String("entry")) {
            name = xml.attributes().value(QLatin1String("name")).toString();
            type = xml.attributes().value(QLatin1String("type")).toString();
            m_types.insert(name, type);
            m_defaults.insert(name, QVariant());
        } else if (xml.isStartElement() && xml.name() == QLatin1String("default") && !name.isEmpty()) {
            const QString text = xml.readElementText();
            if (type == QLatin1String("Bool"))
                m_defaults.insert(name, text.trimmed() == QLatin1String("true"));
            else if (type == QLatin1String("Int"))
                m_defaults.insert(name, text.trimmed().toInt());
            else if (type == QLatin1String("Double"))
                m_defaults.insert(name, text.trimmed().toDouble());
            else
                m_defaults.insert(name, text);
        } else if (xml.isEndElement() && xml.name() == QLatin1String("entry")) {
            // An entry with no <default> still needs a value of its type.
            if (!m_defaults.value(name).isValid())
                m_defaults.insert(name, type == QLatin1String("Bool") ? QVariant(false)
                                      : type == QLatin1String("Int") ? QVariant(0)
                                      : QVariant(QString()));
            name.clear();
        }
    }
    if (xml.hasError())
        m_problems << QStringLiteral("%1: %2").arg(path, xml.errorString());
}
