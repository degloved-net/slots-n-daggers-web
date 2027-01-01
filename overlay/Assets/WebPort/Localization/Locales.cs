using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using UnityEngine.Localization.Settings;

namespace UnityEngine.Localization
{
	public class LocaleIdentifier
	{
		public string Code { get; }

		public CultureInfo CultureInfo { get; }

		public LocaleIdentifier(string code)
		{
			Code = code;
			CultureInfo = CultureInfo.GetCultureInfo(code);
		}
	}

	public class Locale
	{
		private Dictionary<long, string> texts, styles;

		public LocaleIdentifier Identifier { get; }

		public Locale(string code)
		{
			Identifier = new LocaleIdentifier(code);
		}

		public static implicit operator bool(Locale locale) => locale != null;

		public string FindText(long id) => (texts ??= Load(Identifier.Code)).TryGetValue(id, out string text) ? text : "";

		public string FindStyle(long id) => (styles ??= Load(Identifier.Code + " styles")).TryGetValue(id, out string style) ? style : null;

		private static Dictionary<long, string> Load(string name)
		{
			TextAsset file = Resources.Load<TextAsset>("Languages/" + name);
			var found = new Dictionary<long, string>();
			foreach (string line in file.text.Split('\n'))
			{
				int tab = line.IndexOf('\t');
				if (tab > 0)
				{
					found[long.Parse(line.Substring(0, tab))] = line.Substring(tab + 1).Replace("\\n", "\n").Replace("\\t", "\t");
				}
			}
			Resources.UnloadAsset(file);
			return found;
		}
	}
}

namespace UnityEngine.Localization.Settings
{
	public class LocaleList
	{
		public List<Locale> Locales { get; } = Resources.Load<TextAsset>("Languages/languages").text
			.Split(new[] { '\n' }, StringSplitOptions.RemoveEmptyEntries).Select(code => new Locale(code)).ToList();

		public Locale GetLocale(string code) => Find(code) ?? Find(code.Split('-')[0]) ?? Locales[0];

		public Locale GetLocale(CultureInfo culture) => GetLocale(culture.Name);

		public Locale GetLocale(SystemLanguage language)
		{
			switch (language)
			{
				case SystemLanguage.Chinese:
				case SystemLanguage.ChineseSimplified:
				case SystemLanguage.ChineseTraditional:
					return Find("zh");
				default:
					return Locales.Find(locale => locale.Identifier.CultureInfo.EnglishName.StartsWith(language.ToString()));
			}
		}

		private Locale Find(string code) => Locales.Find(locale => locale.Identifier.Code == code)
			?? Locales.Find(locale => locale.Identifier.Code.StartsWith(code + "-"));
	}

	public static class LocalizationSettings
	{
		private static LocaleList available;
		private static Locale selected;

		public static event Action<Locale> SelectedLocaleChanged;

		public static LocaleList AvailableLocales => available ??= new LocaleList();

		public static Locale SelectedLocale
		{
			get => selected ??= AvailableLocales.GetLocale(Application.systemLanguage) ?? AvailableLocales.Locales[0];
			set
			{
				if (value != null && value != SelectedLocale)
				{
					selected = value;
					SelectedLocaleChanged?.Invoke(value);
				}
			}
		}
	}
}
