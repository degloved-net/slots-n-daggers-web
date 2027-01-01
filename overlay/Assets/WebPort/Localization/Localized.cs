using System;
using UnityEngine.Localization.Settings;

namespace UnityEngine.Localization
{
	[Serializable]
	public struct TableEntryReference
	{
		[SerializeField]
		private long m_KeyId;

		public long KeyId => m_KeyId;
	}

	[Serializable]
	public class LocalizedString
	{
		[SerializeField]
		private TableEntryReference m_TableEntryReference;

		public string GetLocalizedString() => LocalizationSettings.SelectedLocale.FindText(m_TableEntryReference.KeyId);
	}

	[Serializable]
	public class LocalizedAsset<TObject> where TObject : Object
	{
		[SerializeField]
		private TableEntryReference m_TableEntryReference;

		public TObject LoadAsset()
		{
			string style = LocalizationSettings.SelectedLocale.FindStyle(m_TableEntryReference.KeyId);
			return style != null ? Resources.Load<TObject>("Styles/" + style) : null;
		}
	}
}

namespace UnityEngine.Localization.Components
{
	public abstract class LocalizedAssetBehaviour<TObject, TReference> : MonoBehaviour
		where TObject : Object where TReference : LocalizedAsset<TObject>, new()
	{
		[SerializeField]
		private TReference m_LocalizedAssetReference = new TReference();

		protected virtual void OnEnable()
		{
			LocalizationSettings.SelectedLocaleChanged += Refresh;
			Refresh(null);
		}

		protected virtual void OnDisable()
		{
			LocalizationSettings.SelectedLocaleChanged -= Refresh;
		}

		protected abstract void UpdateAsset(TObject localizedAsset);

		private void Refresh(Locale locale)
		{
			TObject asset = m_LocalizedAssetReference.LoadAsset();
			if (asset != null)
			{
				UpdateAsset(asset);
			}
		}
	}
}
