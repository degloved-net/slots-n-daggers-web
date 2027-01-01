using UnityEngine;

namespace FMODUnity
{
	public class StudioListener : MonoBehaviour
	{
		private void OnEnable()
		{
			if (!TryGetComponent(out AudioListener _))
			{
				gameObject.AddComponent<AudioListener>();
			}
		}
	}
}
