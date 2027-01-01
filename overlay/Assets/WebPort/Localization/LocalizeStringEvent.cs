using System;
using UnityEngine.Events;
using UnityEngine.Localization.Settings;

namespace UnityEngine.Localization.Components
{
	public class LocalizeStringEvent : MonoBehaviour
	{
		[Serializable]
		public class StringEvent : UnityEvent<string> { }

		[SerializeField]
		private LocalizedString m_StringReference = new LocalizedString();

		[SerializeField]
		private StringEvent m_UpdateString = new StringEvent();

		private void OnEnable()
		{
			LocalizationSettings.SelectedLocaleChanged += Refresh;
			Refresh(null);
		}

		private void OnDisable()
		{
			LocalizationSettings.SelectedLocaleChanged -= Refresh;
		}

		private void Refresh(Locale locale) => m_UpdateString.Invoke(m_StringReference.GetLocalizedString());
	}
}
